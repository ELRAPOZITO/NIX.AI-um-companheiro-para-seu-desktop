using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly Panel navigation = new() { Dock = DockStyle.Left, Width = 244, BackColor = Theme.Panel };
    private readonly Panel toolsPane = new() { Dock = DockStyle.Right, Width = 445, BackColor = Theme.Panel };
    private readonly FlowLayoutPanel chatLinks = new()
    {
        Dock = DockStyle.Fill, AutoScroll = true, WrapContents = false, FlowDirection = FlowDirection.TopDown,
        Padding = new(12, 5, 6, 10)
    };
    private readonly TextBox searchChats = Theme.Field();
    private readonly Button account = Theme.Button("", () => { });
    private readonly Button modelPicker = Theme.Button("", () => { });
    private readonly Button sessionPicker = Theme.Button("", () => { });
    private Button? sendButton;
    private readonly Button pinChat = Theme.Button("", () => { });
    private readonly Button resumeTask = Theme.Button("", () => { });
    private readonly Label title = Theme.Label("");
    private readonly Label activityHint = new()
    {
        Dock = DockStyle.Bottom, Height = 32, TextAlign = ContentAlignment.MiddleCenter, ForeColor = Theme.Muted,
        Font = new Font("Segoe UI", 10)
    };
    private readonly Panel faceHost = new() { Dock = DockStyle.Top, Height = 262, BackColor = Theme.Canvas };
    private readonly Panel readingColumn = new() { Dock = DockStyle.Fill, BackColor = Theme.Canvas };
    private readonly Panel composer = new() { Dock = DockStyle.Bottom, Height = 149, BackColor = Theme.Canvas };

    private void BuildLayout()
    {
        BuildNavigation();
        var details = Theme.Button(L("Atividades", "Activity"), () => ToggleTools(1));
        var projects = Theme.Button(L("Arquivos", "Files"), () => ToggleTools(0));
        var headerTools = Theme.Row(projects, details);
        headerTools.Dock = DockStyle.Right;
        var collapse = Theme.Button("☰", ToggleNavigation);
        collapse.AccessibleName = L("Alternar barra lateral", "Toggle sidebar");
        title.Font = new Font("Segoe UI Semibold", 11);
        title.MaximumSize = new Size(260, 25);
        title.AutoEllipsis = true;
        var header = Theme.Row(collapse, title);
        header.Dock = DockStyle.Left;
        var top = new Panel { Dock = DockStyle.Top, Height = 52, BackColor = Theme.Canvas };
        top.Controls.Add(header);
        top.Controls.Add(headerTools);

        faceHost.Controls.Add(face);
        faceHost.Controls.Add(activityHint);
        faceHost.Controls.Add(stateLabel);
        stateLabel.Dock = DockStyle.Bottom;
        stateLabel.Height = 26;
        stateLabel.AutoSize = false;
        stateLabel.TextAlign = ContentAlignment.MiddleCenter;

        var gestureMenu = new ContextMenuStrip();
        foreach (var (key, pt, english) in new[]
        {
            ("wink", "Piscadinha", "Wink"), ("peace", "Sinal de paz", "Peace"), ("thumb", "Joinha", "Thumbs up"),
            ("wave", "Aceno", "Wave"), ("celebrate", "Comemoração", "Celebrate"), ("shy", "Timidez", "Shy"),
            ("cool", "Cool Charm V2", "Cool Charm V2")
        })
            gestureMenu.Items.Add(L(pt, english), null, (_, _) => face.Gesture(key));
        var gestures = Theme.Button("✦", () => gestureMenu.Show(Cursor.Position));
        gestures.AccessibleName = L("Expressões do NIX", "NIX expressions");
        gestures.Anchor = AnchorStyles.Right | AnchorStyles.Top;
        gestures.Location = new Point(faceHost.Width - 55, 4);
        faceHost.Controls.Add(gestures);
        gestures.BringToFront();

        var console = MakeTerminal();
        var filePanel = MakeExplorer();
        tabs.TabPages.Add(MakeTab(L("Projeto", "Project"), filePanel));
        tabs.TabPages.Add(MakeTab(L("Etapas", "Activity"), activity));
        tabs.TabPages.Add(MakeTab(L("Alterações", "Changes"), changes));
        tabs.TabPages.Add(MakeTab("Terminal", console));
        EnableDarkTabs();
        var fileButtonBar = Theme.Row(IdleButton(L("Salvar", "Save"), () => _ = SaveSelectedAsync()),
            IdleButton(L("Fechar aba", "Close tab"), CloseEditor),
            Theme.Button(L("Buscar", "Find"), FindInEditor),
            IdleButton("Diff", () => _ = UserGitAsync("diff")),
            IdleButton(L("Desfazer", "Undo"), () => _ = UndoAsync()));
        var hide = Theme.Row(Theme.Label(L("FERRAMENTAS", "TOOLS"), true), Theme.Button("×", () => SetToolsVisible(false)));
        Theme.Place(toolsPane, tabs, hide, fileButtonBar);
        toolsPane.Visible = options.ShowTools;

        var centered = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Canvas };
        var transcriptWrap = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Canvas, Padding = new Padding(10, 8, 10, 10) };
        transcriptWrap.Controls.Add(transcript);
        transcript.DetectUrls = true;
        transcript.LinkClicked += (_, e) => Guard(() =>
        {
            if (Uri.TryCreate(e.LinkText, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https") OpenLink(uri);
        });
        readingColumn.Controls.Add(transcriptWrap);
        readingColumn.Controls.Add(faceHost);
        readingColumn.Controls.Add(composer);
        BuildComposer();

        transcript.TextChanged += (_, _) => FitFace();
        centered.Controls.Add(readingColumn);
        centered.Controls.Add(top);
        centered.Resize += (_, _) =>
        {
            var pad = Math.Clamp((centered.ClientSize.Width - 820) / 2, 12, 500);
            readingColumn.Padding = new Padding(pad, 0, pad, 0);
            FitFace();
            FitComposer();
        };
        Controls.Add(centered);
        Controls.Add(toolsPane);
        Controls.Add(navigation);
    }

    private void BuildNavigation()
    {
        var mark = new PictureBox { Image = Icon?.ToBitmap(), Size = new(27, 27), SizeMode = PictureBoxSizeMode.Zoom };
        var brand = Theme.Label("NIX Code");
        brand.Font = new Font("Segoe UI Semibold", 14);
        brand.ForeColor = Theme.Gold;
        var badge = Theme.Row(mark, brand);
        badge.Padding = new Padding(15, 12, 8, 12);

        var create = RailButton(L("＋  Novo chat", "＋  New chat"), NewChat, true);
        var createRow = new Panel { Dock = DockStyle.Top, Height = 41, Padding = new Padding(12, 4, 12, 4) };
        create.Dock = DockStyle.Fill;
        createRow.Controls.Add(create);
        var open = RailButton(L("⊕  Abrir workspace", "⊕  Open workspace"), PickWorkspace);
        var search = new Panel { Dock = DockStyle.Top, Height = 38, Padding = new(14, 6, 12, 5) };
        searchChats.Dock = DockStyle.Fill;
        searchChats.PlaceholderText = L("Pesquisar conversas", "Search conversations");
        searchChats.TextChanged += (_, _) => Guard(RenderChats);
        search.Controls.Add(searchChats);
        var bottom = new FlowLayoutPanel
        {
            Dock = DockStyle.Bottom, Height = 92, FlowDirection = FlowDirection.TopDown, WrapContents = false,
            Padding = new(12, 6, 5, 6)
        };
        var settings = RailButton(L("⚙  Configurações", "⚙  Settings"), EditSettings);
        account.TextAlign = ContentAlignment.MiddleLeft;
        account.Width = 214;
        account.Click += (_, _) => Guard(() => EditSettings(profile: true));
        idleControls.Add(account);
        bottom.Controls.Add(settings);
        bottom.Controls.Add(account);

        navigation.Controls.Add(chatLinks);
        navigation.Controls.Add(open);
        navigation.Controls.Add(search);
        navigation.Controls.Add(createRow);
        navigation.Controls.Add(badge);
        navigation.Controls.Add(bottom);
        idleControls.Add(chatLinks);
    }

    private void BuildComposer()
    {
        var box = new ComposerPanel
        {
            Dock = DockStyle.Fill, BackColor = Theme.Canvas, Padding = new(12, 11, 12, 7)
        };
        composer.Padding = new Padding(6, 0, 6, 12);
        composer.Controls.Add(box);
        taskInput.Dock = DockStyle.Fill;
        taskInput.Multiline = true;
        taskInput.MaxLength = 6000;
        taskInput.ScrollBars = ScrollBars.Vertical;
        taskInput.BorderStyle = BorderStyle.None;
        taskInput.BackColor = Theme.Control;
        taskInput.Font = new Font("Segoe UI", 12);
        taskInput.PlaceholderText = L("Envie uma mensagem ao NIX…", "Message NIX…");
        taskInput.KeyDown += (_, e) =>
        {
            if (e.Control && e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; _ = StartAsync(); }
        };
        taskInput.TextChanged += (_, _) =>
        {
            var lines = taskInput.GetLineFromCharIndex(taskInput.TextLength) + 1;
            composer.Height = 149 + 20 * Math.Clamp(lines - 2, 0, 4);
            if (job is null) face.Interact();
        };
        var attach = IdleButton("＋", AttachFile);
        attach.AccessibleName = L("Anexar arquivo", "Attach file");
        var lookup = IdleButton("⌕", () => _ = SearchFromComposerAsync());
        lookup.AccessibleName = L("Pesquisar na Wikipédia", "Search Wikipedia");
        var actions = Theme.Row(attach, lookup, modelPicker, sessionPicker);
        actions.Dock = DockStyle.Fill;
        actions.AutoSize = false;
        actions.Padding = new(0, 5, 0, 0);
        sessionPicker.Text = L("Sessão ▾", "Session ▾");
        var sessionMenu = new ContextMenuStrip();
        sessionPicker.Click += (_, _) =>
        {
            sessionMenu.Items.Clear();
            AddChoice(sessionMenu, mode, L("Modo", "Mode"));
            AddChoice(sessionMenu, permission, L("Permissões", "Permissions"));
            sessionMenu.Show(sessionPicker, new Point(0, sessionPicker.Height));
        };
        modelPicker.AutoSize = false;
        modelPicker.Width = 132;
        var menu = new ContextMenuStrip();
        modelPicker.Click += (_, _) =>
        {
            menu.Items.Clear();
            for (var i = 0; i < profiles.Items.Count; i++)
            {
                var index = i;
                var name = ModelAt(index);
                var caption = profiles.Items[i] + (name.Length == 0 ? "" : " · " + name);
                var item = new ToolStripMenuItem(caption) { Checked = index == options.Profile };
                item.Click += (_, _) => profiles.SelectedIndex = index;
                menu.Items.Add(item);
            }
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(L("Configurar modelos", "Configure models"), null, (_, _) => Guard(() => EditSettings()));
            menu.Show(modelPicker, new Point(0, modelPicker.Height));
        };
        pinChat.Text = L("Fixar", "Pin");
        pinChat.Click += (_, _) => Guard(TogglePin);
        resumeTask.Text = L("Retomar", "Resume");
        resumeTask.Click += (_, _) => _ = StartAsync(true);
        idleControls.AddRange([modelPicker, sessionPicker]);
        var workspaceButton = IdleButton(L("Workspace", "Workspace"), PickWorkspace);
        var contextRow = Theme.Row(workspaceButton, workspaceLabel, pinChat, resumeTask);
        contextRow.Dock = DockStyle.Top;
        contextRow.Padding = new(0, 0, 2, 7);
        sendButton = IdleButton(L("Enviar ↑", "Send ↑"), () => _ = StartAsync(), true);
        stop.Visible = false;
        var buttons = Theme.Row(sendButton, stop);
        buttons.Dock = DockStyle.Right;
        buttons.Padding = new(3, 5, 0, 0);
        var toolbar = new Panel { Dock = DockStyle.Bottom, Height = 42, BackColor = Theme.Control };
        toolbar.Controls.Add(actions);
        toolbar.Controls.Add(buttons);
        box.Controls.Add(taskInput);
        box.Controls.Add(toolbar);
        box.Controls.Add(contextRow);
    }

    private static void AddChoice(ContextMenuStrip menu, ComboBox options, string label)
    {
        var group = new ToolStripMenuItem(label);
        for (var i = 0; i < options.Items.Count; i++)
        {
            var index = i;
            var item = new ToolStripMenuItem(options.Items[i]?.ToString() ?? "") { Checked = i == options.SelectedIndex };
            item.Click += (_, _) => options.SelectedIndex = index;
            group.DropDownItems.Add(item);
        }
        menu.Items.Add(group);
    }

    private void FitFace()
    {
        var available = readingColumn.ClientSize.Height - composer.Height;
        faceHost.Height = transcript.TextLength == 0
            ? Math.Clamp(available - 44, 180, 445)
            : Math.Clamp(available / 2, 168, 300);
    }

    private void FitComposer()
    {
        modelPicker.Width = readingColumn.ClientSize.Width - readingColumn.Padding.Horizontal < 440 ? 93 : 128;
    }

    private void EnableDarkTabs()
    {
        tabs.DrawMode = TabDrawMode.OwnerDrawFixed;
        tabs.ItemSize = new Size(88, 29);
        tabs.DrawItem += (_, e) =>
        {
            var selection = e.Index == tabs.SelectedIndex;
            using var surface = new SolidBrush(selection ? Theme.Control : Theme.Panel);
            e.Graphics.FillRectangle(surface, e.Bounds);
            TextRenderer.DrawText(e.Graphics, tabs.TabPages[e.Index].Text, Theme.Sans, e.Bounds,
                selection ? Theme.Gold : Theme.Muted, TextFormatFlags.VerticalCenter | TextFormatFlags.HorizontalCenter |
                    TextFormatFlags.EndEllipsis);
        };
    }

    private void ApplyPaneWidths()
    {
        toolsPane.Width = Math.Clamp(ClientSize.Width / 3, 315, 500);
        navigation.Visible = options.ShowSidebar && (!toolsPane.Visible || ClientSize.Width >= 1050);
    }

    private void ToggleNavigation()
    {
        if (toolsPane.Visible && ClientSize.Width < 1050)
        {
            toolsPane.Visible = false;
            options.ShowTools = false;
            options.ShowSidebar = true;
        }
        else options.ShowSidebar = !options.ShowSidebar;
        ApplyPaneWidths();
        options.Save();
    }

    private void ToggleTools(int tab)
    {
        var show = !toolsPane.Visible || tabs.SelectedIndex != tab;
        if (show) tabs.SelectedIndex = tab;
        SetToolsVisible(show);
    }

    private void SetToolsVisible(bool value)
    {
        toolsPane.Visible = value;
        options.ShowTools = value;
        ApplyPaneWidths();
        options.Save();
    }

    private Button RailButton(string caption, Action action, bool accent = false, bool register = true)
    {
        var button = register ? IdleButton(caption, action, accent) : Theme.Button(caption, action, accent);
        button.AutoSize = false;
        button.Size = new Size(208, 33);
        button.TextAlign = ContentAlignment.MiddleLeft;
        button.AutoEllipsis = true;
        button.FlatAppearance.BorderSize = 0;
        button.FlatAppearance.MouseOverBackColor = Color.FromArgb(53, 47, 37);
        button.Margin = new Padding(0, 2, 0, 2);
        if (register && button != account) button.Dock = DockStyle.Top;
        return button;
    }

    private sealed class ComposerPanel : Panel
    {
        public ComposerPanel() => DoubleBuffered = true;

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            base.OnPaintBackground(e);
            if (Width < 28 || Height < 28) return;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using var path = new GraphicsPath();
            path.AddRoundedRectangle(new RectangleF(1, 1, Width - 3, Height - 3), new SizeF(16, 16));
            using var fill = new SolidBrush(Theme.Control);
            using var edge = new Pen(Theme.Edge);
            e.Graphics.FillPath(fill, path);
            e.Graphics.DrawPath(edge, path);
        }
    }
}
