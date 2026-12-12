namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly ChatCatalog chatCatalog = new(Settings.StatePath);
    private ChatEntry? activeChat;
    private readonly Stack<ChatEntry> backChats = new();
    private readonly Stack<ChatEntry> forwardChats = new();
    private readonly HashSet<string> collapsedProjects = new(StringComparer.OrdinalIgnoreCase);
    private bool showArchived;
    private int chatListLimit = 8;
    private readonly Dictionary<(Guid Id, string Workspace), string> drafts = new();
    private FluentButton? goBack;
    private FluentButton? goForward;

    private ChatEntry ResolveChatEntry(ChatEntry entry) => chatCatalog.Read()
        .FirstOrDefault(item => SameChat(item, entry)) ?? entry;

    private static bool SameChat(ChatEntry? first, ChatEntry second) =>
        first?.Id == second.Id && SameWorkspace(first.Workspace, second.Workspace);

    private void NavigateChat(Stack<ChatEntry> from, Stack<ChatEntry> to)
    {
        if (job is not null) return;
        while (from.TryPeek(out var candidate))
        {
            var entry = ResolveChatEntry(candidate);
            if (entry.Archived || SameChat(activeChat, entry) ||
                entry.Workspace is { } path && !Directory.Exists(path))
            {
                from.Pop();
                continue;
            }
            var previous = activeChat;
            if (!TryOpenChat(entry, recordNavigation: false)) break;
            from.Pop();
            if (previous is not null) to.Push(previous);
            break;
        }
        UpdateChatNavigation();
    }

    private void UpdateChatNavigation()
    {
        if (goBack is not null) goBack.Enabled = job is null && settingsView is null && backChats.Count > 0;
        if (goForward is not null) goForward.Enabled = job is null && settingsView is null && forwardChats.Count > 0;
    }

    private ChatEntry Draft(string? path, bool companion) =>
        new(Guid.NewGuid(), path, L("Novo chat", "New chat"), false, DateTimeOffset.UtcNow, companion);

    private void NewChat()
    {
        var selected = workspace?.Root;
        OpenChat(Draft(selected, InAiMode));
        taskInput.Focus();
    }

    private void OpenProject(string path)
    {
        var selected = new Workspace(path);
        var projectChats = chatCatalog.Read().Where(item => SameWorkspace(item.Workspace, selected.Root)).ToArray();
        var existing = projectChats.Where(item => !item.Archived).MaxBy(item => item.Updated);
        if (projectChats.Length == 0)
        {
            var legacy = new MemoryStore(Settings.StatePath, selected.Root);
            var first = legacy.Conversation().FirstOrDefault(message => message.Role == "user");
            var checkpoint = legacy.Load();
            if (first is not null || checkpoint is not null)
                existing = chatCatalog.Commit(new(Guid.Empty, selected.Root, ChatTitle(first?.Content ?? checkpoint!.Goal),
                    false, DateTimeOffset.UtcNow, false));
        }
        OpenChat(existing ?? Draft(selected.Root, false));
    }

    private void OpenChat(ChatEntry entry) => TryOpenChat(entry, recordNavigation: true);

    private bool TryOpenChat(ChatEntry entry, bool recordNavigation)
    {
        if (job is not null) return false;
        var before = activeChat;
        if (SameChat(before, entry)) return true;
        var switching = !SameWorkspace(workspace?.Root, entry.Workspace);
        if (switching && editors.Values.Any(value => value.Editor.Box.Modified) && MessageBox.Show(this,
            L("Trocar de projeto descarta edições manuais pendentes.", "Switching projects discards unsaved manual edits."),
            "NIX Amber", MessageBoxButtons.OKCancel) != DialogResult.OK) return false;

        var selected = entry.Workspace is null ? null : new Workspace(entry.Workspace);
        var selectedMemory = new MemoryStore(Settings.StatePath, selected?.Root ?? "NIX Companion", entry.Id);
        var previous = selectedMemory.Conversation().ToList();
        var checkpoint = selectedMemory.Load();
        if (before is not null)
        {
            var key = DraftKey(before);
            if (taskInput.TextLength == 0) drafts.Remove(key);
            else drafts[key] = taskInput.Text;
        }
        if (switching)
        {
            foreach (var page in editors.Keys.ToArray()) { tabs.RemovePage(page); page.Dispose(); }
            editors.Clear();
        }
        workspace = selected;
        memory = selectedMemory;
        activeChat = entry;
        if (before?.Companion != entry.Companion) ChangeModePalette(entry.Companion, before is not null);
        conversationView.SetMode(entry.Companion);
        conversation = previous;
        options.LastWorkspace = selected?.Root;
        options.LastChat = entry.Archived ? null : entry;
        options.Save();

        activity.Clear();
        changes.Clear();
        terminal.Clear();
        taskInput.Text = drafts.GetValueOrDefault(DraftKey(entry), "");
        conversationView.Show(conversation, L("Você", "You"));
        if (checkpoint is not null)
        {
            if (!string.IsNullOrWhiteSpace(checkpoint.Plan)) Append(activity, checkpoint.Plan + "\n\n");
            foreach (var receipt in checkpoint.Receipts)
                Append(activity, $"{receipt.At.ToLocalTime():HH:mm:ss}  {receipt.Tool}  {receipt.Target}  {receipt.Result}\n");
        }
        RefreshFiles();
        RefreshChanges();
        RefreshResumeButton();
        PopulateStatus();
        RenderChats();
        if (checkpoint is { Stage: Stage.Interrupted or Stage.Cancelled or Stage.Failed })
            SetState(new(checkpoint.Stage, L("Checkpoint disponível em Retomar", "Checkpoint available under Resume")));
        else
            SetState(new(Stage.Idle, L("Pronto", "Ready")));
        if (recordNavigation && before is not null && !SameChat(before, entry))
        {
            backChats.Push(before);
            forwardChats.Clear();
        }
        UpdateChatNavigation();
        return true;
    }

    private static (Guid, string) DraftKey(ChatEntry entry) =>
        (entry.Id, entry.Workspace?.ToUpperInvariant() ?? "");

    private void RememberChat(string goal)
    {
        var current = activeChat ?? Draft(workspace?.Root, InAiMode);
        if (conversation.Count == 0) current = current with { Title = ChatTitle(goal) };
        activeChat = chatCatalog.Commit(current with
        {
            Updated = DateTimeOffset.UtcNow
        });
        options.LastChat = activeChat;
        options.Save();
        PopulateStatus();
        RenderChats();
    }

    private void TogglePin()
    {
        if (activeChat is not { } entry || conversation.Count == 0) return;
        ChangeChat(entry, current => current with { Pinned = !current.Pinned });
    }

    private void RenderChats()
    {
        var all = chatCatalog.Read().Where(item => item.Archived == showArchived)
            .OrderByDescending(item => item.Updated).ToArray();
        var filter = searchChats.Text.Trim();
        var matched = all.Where(item => item.Title.Contains(filter, StringComparison.CurrentCultureIgnoreCase) ||
            (item.Workspace?.Contains(filter, StringComparison.OrdinalIgnoreCase) ?? false)).ToArray();
        chatLinks.SuspendLayout();
        try
        {
            while (chatLinks.Controls.Count > 0) chatLinks.Controls[0].Dispose();
            var max = chatListLimit;
            bool hidden = false;
            void AddRows(IEnumerable<ChatEntry> entries, int indent = 0)
            {
                var rows = entries.Take(max).ToArray();
                foreach (var entry in rows) AddChatRow(entry, indent);
                hidden |= entries.Skip(rows.Length).Any();
            }

            if (showArchived || filter.Length > 0)
            {
                AddSectionTitle(showArchived ? L("Arquivadas", "Archived") : L("Resultados", "Results"));
                AddRows(matched);
            }
            else
            {
                if (matched.Any(item => item.Pinned))
                {
                    AddSectionTitle(L("Fixados", "Pinned"));
                    AddRows(matched.Where(item => item.Pinned));
                }

                var projects = matched.Where(item => item.Workspace is not null)
                    .GroupBy(item => item.Workspace!, StringComparer.OrdinalIgnoreCase)
                    .Select(group => (Path: group.Key, Rows: group.ToArray())).ToList();
                if (workspace is { } current && !projects.Any(group => SameWorkspace(group.Path, current.Root)))
                    projects.Insert(0, (current.Root, []));
                AddProjectsHeading();
                foreach (var project in projects.Take(max))
                {
                    var expanded = !collapsedProjects.Contains(project.Path);
                    var label = ProjectLabel(project.Path);
                    var group = RailButton(label, () =>
                    {
                        var focus = ContainsFocus;
                        if (!collapsedProjects.Add(project.Path)) collapsedProjects.Remove(project.Path);
                        RenderChats();
                        if (focus)
                            chatLinks.Controls.OfType<FluentButton>().FirstOrDefault(row =>
                                row.Tag is string path && SameWorkspace(path, project.Path))?.Focus();
                    }, register: false, icon: FluentIcon.Folder);
                    group.Tag = project.Path;
                    group.Height = Ui(AmberTheme.RowHeight);
                    group.TrailingGlyph = expanded ? FluentIcon.Down : FluentIcon.Forward;
                    group.AccessibleName = label + (expanded ? L(" · recolher projeto", " · collapse project") :
                        L(" · expandir projeto", " · expand project"));
                    chatLinks.Controls.Add(group);
                    if (expanded) AddRows(project.Rows.Where(item => !item.Pinned), Ui(15));
                }
                hidden |= projects.Count > max;
                if (matched.Any(item => item.Workspace is null && !item.Pinned))
                {
                    AddSectionTitle(L("Recentes", "Recent"));
                    AddRows(matched.Where(item => item.Workspace is null && !item.Pinned));
                }
            }

            if (matched.Length == 0 && (filter.Length > 0 || showArchived))
                AddSectionTitle(L("Nenhuma conversa encontrada", "No matching conversations"));
            if (hidden)
                chatLinks.Controls.Add(RailButton(L("Mostrar mais", "Show more"),
                    () => { chatListLimit += 8; RenderChats(); }, register: false, icon: FluentIcon.Down));
            else if (chatListLimit > 8)
                chatLinks.Controls.Add(RailButton(L("Mostrar menos", "Show less"),
                    () => { chatListLimit = 8; RenderChats(); }, register: false, icon: FluentIcon.Up));
        }
        finally { chatLinks.ResumeLayout(); }
        ResizeChatLinks();
        SetChatLinksEnabled(job is null);
    }

    private void SetChatLinksEnabled(bool enabled)
    {
        foreach (Control entry in chatLinks.Controls)
            if (entry is not Label) entry.Enabled = enabled;
        UpdateChatNavigation();
    }

    private void AddChatRow(ChatEntry entry, int indent)
    {
        var row = new AmberSurfacePanel
        {
            Height = Ui(AmberTheme.RowHeight), Margin = new Padding(0, 1, 0, 1)
        };
        var button = RailButton(entry.Title, () => Guard(() => OpenChat(entry)), register: false);
        button.Selected = SameChat(activeChat, entry);
        button.WrapTitle = button.Selected;
        button.Dock = DockStyle.Fill;
        button.Padding = new Padding(Ui(9) + indent, 0, Ui(25), 0);
        var menu = Theme.Menu();
        menu.Items.Add(entry.Pinned ? L("Desafixar", "Unpin") : L("Fixar", "Pin"), null,
            (_, _) => Guard(() => ChangeChat(entry, current => current with { Pinned = !current.Pinned })));
        menu.Items.Add(L("Renomear…", "Rename…"), null, (_, _) => Guard(() => RenameChat(entry)));
        menu.Items.Add(entry.Archived ? L("Desarquivar", "Unarchive") : L("Arquivar", "Archive"), null,
            (_, _) => Guard(() => ChangeChat(entry, current => current with { Archived = !current.Archived })));
        var more = Theme.IconButton(L("Ações da conversa", "Conversation actions"), FluentIcon.Options, () => { });
        more.Dock = DockStyle.Right;
        more.Width = Ui(29);
        more.MinimumSize = Size.Empty;
        more.Visible = false;
        more.Click += (_, _) => menu.Show(more, new Point(0, more.Height));
        button.ContextMenuStrip = menu;
        row.Disposed += (_, _) => menu.Dispose();
        row.Controls.Add(button);
        row.Controls.Add(more);
        row.Resize += (_, _) => more.Location = new Point(row.Width - more.Width, 0);
        more.Dock = DockStyle.None;
        more.Height = row.Height;
        more.BringToFront();
        void Reveal() => more.Visible = row.ContainsFocus || row.RectangleToScreen(row.ClientRectangle).Contains(Cursor.Position);
        foreach (var item in new Control[] { row, button, more })
        {
            item.MouseEnter += (_, _) => Reveal();
            item.MouseLeave += (_, _) => Reveal();
            item.GotFocus += (_, _) => Reveal();
            item.LostFocus += (_, _) => { if (row.IsHandleCreated) row.BeginInvoke(Reveal); };
        }
        chatLinks.Controls.Add(row);
    }

    private void ChangeChat(ChatEntry entry, Func<ChatEntry, ChatEntry> edit)
    {
        if (job is not null) return;
        var updated = chatCatalog.Commit(edit(ResolveChatEntry(entry)));
        if (SameChat(activeChat, updated))
        {
            activeChat = updated;
            options.LastChat = updated.Archived ? null : updated;
            options.Save();
            PopulateStatus();
        }
        RenderChats();
    }

    private void RenameChat(ChatEntry entry)
    {
        using var dialog = new Form
        {
            Text = L("Renomear conversa", "Rename conversation"), StartPosition = FormStartPosition.CenterParent,
            FormBorderStyle = FormBorderStyle.FixedDialog, MinimizeBox = false, MaximizeBox = false,
            ClientSize = new Size(Ui(420), Ui(108)), BackColor = Theme.Panel, ForeColor = Theme.Ink,
            Padding = new Padding(Ui(14))
        };
        var input = Theme.Field();
        input.Text = entry.Title;
        input.MaxLength = 120;
        input.Dock = DockStyle.Top;
        input.AccessibleName = dialog.Text;
        var save = Theme.Button(L("Salvar", "Save"), () => dialog.DialogResult = DialogResult.OK, true);
        var cancel = Theme.Button(L("Cancelar", "Cancel"), () => dialog.DialogResult = DialogResult.Cancel);
        var buttons = Theme.Row(save, cancel);
        buttons.Dock = DockStyle.Bottom;
        dialog.Controls.Add(input);
        dialog.Controls.Add(buttons);
        dialog.AcceptButton = save;
        dialog.CancelButton = cancel;
        dialog.Shown += (_, _) => { DarkTitleBar.Apply(dialog.Handle); input.SelectAll(); input.Focus(); };
        if (dialog.ShowDialog(this) == DialogResult.OK && input.Text.Trim() is { Length: > 0 } title)
            ChangeChat(entry, current => current with { Title = title });
    }

    private void AddProjectsHeading()
    {
        var row = new AmberSurfacePanel { Height = Ui(29), Margin = new Padding(0, Ui(13), 0, Ui(3)) };
        var label = Theme.Label(L("PROJETOS", "PROJECTS"), true);
        label.Font = Theme.Small;
        label.BackColor = Color.Transparent;
        label.AutoSize = false;
        label.Location = new Point(Ui(4), Ui(3));
        label.Size = new Size(Ui(75), Ui(24));
        var add = Theme.IconButton(L("Abrir projeto", "Open project"), FluentIcon.Add, () => Guard(PickWorkspace));
        add.MinimumSize = Size.Empty;
        add.Size = new Size(Ui(25), Ui(26));
        row.Controls.Add(label);
        row.Controls.Add(add);
        row.Resize += (_, _) => add.Location = new Point(Math.Max(0, row.Width - add.Width - Ui(2)), 0);
        chatLinks.Controls.Add(row);
    }

    private void ToggleArchivedChats()
    {
        showArchived = !showArchived;
        chatListLimit = 8;
        RenderChats();
        chatViewport.ScrollTo(0);
    }

    private void AddSectionTitle(string text)
    {
        var section = Theme.Label(text.ToUpperInvariant(), true);
        section.BackColor = Color.Transparent;
        section.Margin = new Padding(Ui(4), Ui(18), 0, Ui(6));
        section.Font = Theme.Small;
        chatLinks.Controls.Add(section);
    }

    private string ChatTitle(string content)
    {
        var oneLine = string.Join(' ', content.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return oneLine.Length switch
        {
            0 => L("Novo chat", "New chat"),
            > 60 => oneLine[..60] + "…",
            _ => oneLine
        };
    }

    private static string ProjectLabel(string path)
    {
        var name = Path.GetFileName(Path.TrimEndingDirectorySeparator(path));
        return name.Length == 0 ? path : name;
    }

    private static bool SameWorkspace(string? a, string? b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);
}
