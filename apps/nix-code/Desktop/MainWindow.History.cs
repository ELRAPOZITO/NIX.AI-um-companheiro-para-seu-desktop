namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly ChatCatalog chatCatalog = new(Settings.StatePath);
    private ChatEntry? activeChat;

    private ChatEntry Draft(string? path, bool companion) =>
        new(Guid.NewGuid(), path, L("Novo chat", "New chat"), false, DateTimeOffset.UtcNow, companion);

    private void NewChat()
    {
        var selected = workspace?.Root;
        OpenChat(Draft(selected, selected is null || mode.SelectedIndex == 1));
        taskInput.Focus();
    }

    private void OpenProject(string path)
    {
        var selected = new Workspace(path);
        var existing = chatCatalog.Read().Where(item => SameWorkspace(item.Workspace, selected.Root))
            .MaxBy(item => item.Updated);
        if (existing is null)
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

    private void OpenChat(ChatEntry entry)
    {
        var switching = !SameWorkspace(workspace?.Root, entry.Workspace);
        if (switching && editors.Values.Any(value => value.Editor.Box.Modified) && MessageBox.Show(this,
            L("Trocar de projeto descarta edições manuais pendentes.", "Switching projects discards unsaved manual edits."),
            "NIX Code", MessageBoxButtons.OKCancel) != DialogResult.OK) return;

        var selected = entry.Workspace is null ? null : new Workspace(entry.Workspace);
        var selectedMemory = new MemoryStore(Settings.StatePath, selected?.Root ?? "NIX Companion", entry.Id);
        var previous = selectedMemory.Conversation().ToList();
        var checkpoint = selectedMemory.Load();
        if (switching)
        {
            foreach (var page in editors.Keys.ToArray()) { tabs.TabPages.Remove(page); page.Dispose(); }
            editors.Clear();
        }
        workspace = selected;
        memory = selectedMemory;
        activeChat = entry;
        conversation = previous;
        mode.SelectedIndex = entry.Companion ? 1 : 0;
        options.LastWorkspace = selected?.Root;
        options.LastChat = entry;
        options.Save();

        activity.Clear();
        changes.Clear();
        terminal.Clear();
        taskInput.Clear();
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
    }

    private void RememberChat(string goal)
    {
        var current = activeChat ?? Draft(workspace?.Root, mode.SelectedIndex == 1);
        if (conversation.Count == 0) current = current with { Title = ChatTitle(goal) };
        activeChat = chatCatalog.Commit(current with
        {
            Updated = DateTimeOffset.UtcNow, Companion = mode.SelectedIndex == 1
        });
        options.LastChat = activeChat;
        options.Save();
        PopulateStatus();
        RenderChats();
    }

    private void TogglePin()
    {
        if (activeChat is not { } entry || conversation.Count == 0) return;
        activeChat = chatCatalog.Commit(entry with { Pinned = !entry.Pinned });
        options.LastChat = activeChat;
        options.Save();
        RenderChats();
        PopulateStatus();
    }

    private void RenderChats()
    {
        var all = chatCatalog.Read().OrderByDescending(item => item.Updated).ToArray();
        var filter = searchChats.Text.Trim();
        var matched = all.Where(item => item.Title.Contains(filter, StringComparison.CurrentCultureIgnoreCase) ||
            (item.Workspace?.Contains(filter, StringComparison.OrdinalIgnoreCase) ?? false)).ToArray();
        chatLinks.SuspendLayout();
        try
        {
            while (chatLinks.Controls.Count > 0) chatLinks.Controls[0].Dispose();
            AddChatSection(L("Fixados", "Pinned"), matched.Where(item => item.Pinned));
            if (filter.Length == 0)
            {
                var group = all.Where(item => item.Workspace is not null)
                    .GroupBy(item => item.Workspace!, StringComparer.OrdinalIgnoreCase).Take(12).ToArray();
                if (group.Length > 0)
                {
                    AddSectionTitle(L("Projetos", "Projects"));
                    foreach (var project in group)
                    {
                        var entry = project.First();
                        chatLinks.Controls.Add(RailButton(Path.GetFileName(project.Key),
                            () => Guard(() => OpenChat(entry)), register: false, icon: FluentIcon.Folder));
                    }
                }
            }
            AddChatSection(L("Conversas recentes", "Recent chats"), matched.Where(item => !item.Pinned));
            if (filter.Length > 0 && matched.Length == 0)
                AddSectionTitle(L("Nenhuma conversa encontrada", "No matching conversations"));
        }
        finally { chatLinks.ResumeLayout(); }
        ResizeChatLinks();
        SetChatLinksEnabled(job is null);
    }

    private void SetChatLinksEnabled(bool enabled)
    {
        foreach (var entry in chatLinks.Controls.OfType<FluentButton>()) entry.Enabled = enabled;
    }

    private void AddChatSection(string group, IEnumerable<ChatEntry> entries)
    {
        var rows = entries.Take(50).ToArray();
        if (rows.Length == 0) return;
        AddSectionTitle(group);
        foreach (var entry in rows)
        {
            var button = RailButton(entry.Title, () => Guard(() => OpenChat(entry)), register: false,
                icon: entry.Pinned ? FluentIcon.Pin : FluentIcon.History);
            button.Selected = activeChat?.Id == entry.Id && SameWorkspace(activeChat.Workspace, entry.Workspace);
            chatLinks.Controls.Add(button);
        }
    }

    private void AddSectionTitle(string text)
    {
        var section = Theme.Label(text, true);
        section.Margin = new Padding(4, 13, 0, 4);
        section.Font = new Font("Segoe UI Semibold", 9);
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

    private static bool SameWorkspace(string? a, string? b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);
}
