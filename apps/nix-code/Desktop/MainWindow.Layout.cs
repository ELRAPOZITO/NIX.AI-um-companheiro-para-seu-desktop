namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly Panel navigation = new() { Dock = DockStyle.Left, Width = 230, BackColor = Theme.Panel };
    private readonly Panel toolsPane = new() { Dock = DockStyle.Right, Width = 445, BackColor = Theme.Panel };
    private readonly FlowLayoutPanel chatLinks = new()
    {
        Dock = DockStyle.Fill, AutoScroll = true, WrapContents = false, FlowDirection = FlowDirection.TopDown,
        Padding = new(10, 8, 4, 8)
    };
    private readonly TextBox searchChats = Theme.Field();
    private readonly FluentButton account = Theme.Button("", () => { }, icon: FluentIcon.Person);
    private readonly FluentButton modelPicker = Theme.Button("", () => { }, icon: FluentIcon.Code);
    private readonly FluentButton sessionPicker = Theme.Button("", () => { }, icon: FluentIcon.Shield);
    private Button? sendButton;
    private readonly Button pinChat = Theme.Button("", () => { }, icon: FluentIcon.Pin);
    private readonly Button resumeTask = Theme.Button("", () => { }, icon: FluentIcon.Refresh);
    private readonly Label title = Theme.Label("");
    private readonly Label activityHint = new()
    {
        Dock = DockStyle.Bottom, Height = 23, TextAlign = ContentAlignment.MiddleCenter,
        ForeColor = Theme.Muted, Font = Theme.Small
    };
    private readonly Panel faceHost = new() { BackColor = Theme.Canvas };
    private readonly Panel readingColumn = new() { Dock = DockStyle.Fill, BackColor = Theme.Canvas };
    private readonly Panel composer = new() { Dock = DockStyle.Bottom, Height = 127, BackColor = Theme.Canvas };
    private readonly System.Windows.Forms.Timer railTimer = new() { Interval = 15 };
    private long railStart;
    private int railFrom;
    private int railTo;
    private int RailWidth => (int)Math.Round(230 * DeviceDpi / 96.0);

    private void BuildLayout()
    {
        BuildNavigation();
        railTimer.Tick += (_, _) => AnimateRail();
        FormClosed += (_, _) => railTimer.Dispose();
        var details = Theme.Button(L("Etapas", "Activity"), () => ToggleTools(1), icon: FluentIcon.Task);
        var projects = Theme.Button(L("Arquivos", "Files"), () => ToggleTools(0), icon: FluentIcon.File);
        var headerTools = Theme.Row(projects, details);
        headerTools.Dock = DockStyle.Right;
        var collapse = Theme.IconButton(L("Alternar barra lateral", "Toggle sidebar"), FluentIcon.Menu, ToggleNavigation);
        title.Font = Theme.Semibold;
        title.MaximumSize = new Size(280, 25);
        title.AutoEllipsis = true;
        title.Margin = new Padding(7, 10, 5, 0);
        var header = Theme.Row(collapse, title);
        header.Dock = DockStyle.Left;
        var top = new Panel { Dock = DockStyle.Top, Height = 55, BackColor = Theme.Canvas };
        top.Controls.Add(header);
        top.Controls.Add(headerTools);
        top.Resize += (_, _) => title.MaximumSize = new Size(
            Math.Clamp(top.ClientSize.Width - headerTools.Width - collapse.Width - 48, 70, 280), 25);
        top.MouseDown += (_, e) => { if (e.Button == MouseButtons.Left) DarkTitleBar.Drag(Handle); };

        BuildFaceSlot();

        tabs.TabPages.Add(MakeTab(L("Projeto", "Project"), MakeExplorer()));
        tabs.TabPages.Add(MakeTab(L("Etapas", "Activity"), activity));
        tabs.TabPages.Add(MakeTab(L("Alterações", "Changes"), changes));
        tabs.TabPages.Add(MakeTab("Terminal", MakeTerminal()));
        EnableDarkTabs();
        var fileButtonBar = Theme.Row(IdleButton(L("Salvar", "Save"), () => _ = SaveSelectedAsync(), icon: FluentIcon.Save),
            IdleButton(L("Fechar", "Close tab"), CloseEditor, icon: FluentIcon.Remove),
            Theme.IconButton(L("Buscar no arquivo", "Find in file"), FluentIcon.Find, FindInEditor),
            IdleButton("Diff", () => _ = UserGitAsync("diff")),
            IdleButton(L("Desfazer", "Undo"), () => _ = UndoAsync(), icon: FluentIcon.Undo));
        var hide = Theme.Row(Theme.IconButton(L("Recolher ferramentas", "Hide tools"), FluentIcon.Remove,
            () => SetToolsVisible(false)), Theme.Label(L("Ferramentas", "Tools"), true));
        Theme.Place(toolsPane, tabs, hide, fileButtonBar);
        toolsPane.Visible = options.ShowTools;

        var centered = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Canvas };
        conversationView.AttachFace(faceHost);
        readingColumn.Controls.Add(conversationView);
        readingColumn.Controls.Add(composer);
        BuildComposer();

        centered.Controls.Add(readingColumn);
        centered.Controls.Add(top);
        centered.Resize += (_, _) =>
        {
            var pad = Math.Clamp((centered.ClientSize.Width - 830) / 2, 10, 470);
            readingColumn.Padding = new Padding(pad, 0, pad, 0);
            modelPicker.Width = readingColumn.ClientSize.Width - readingColumn.Padding.Horizontal < 460 ? 89 : 134;
        };
        Controls.Add(centered);
        Controls.Add(toolsPane);
        Controls.Add(navigation);
    }

    private void BuildFaceSlot()
    {
        var footer = new Panel { Dock = DockStyle.Bottom, Height = 56, BackColor = Theme.Canvas };
        stateLabel.Dock = DockStyle.Top;
        stateLabel.Height = 25;
        stateLabel.AutoSize = false;
        stateLabel.Font = Theme.Semibold;
        stateLabel.TextAlign = ContentAlignment.MiddleCenter;
        footer.Controls.Add(activityHint);
        footer.Controls.Add(stateLabel);
        var show = Theme.IconButton(L("Expandir etapas", "Expand activity"), FluentIcon.Task, () => ToggleTools(1));
        show.Anchor = AnchorStyles.Right | AnchorStyles.Bottom;
        footer.Resize += (_, _) => show.Location = new Point(Math.Max(2, footer.ClientSize.Width - 44), 8);
        footer.Controls.Add(show);
        show.BringToFront();
        faceHost.Controls.Add(face);
        faceHost.Controls.Add(footer);

        var gestureMenu = Theme.Menu();
        foreach (var (key, pt, english) in new[]
        {
            ("wink", "Piscadinha", "Wink"), ("peace", "Sinal de paz", "Peace"), ("thumb", "Joinha", "Thumbs up"),
            ("wave", "Aceno", "Wave"), ("celebrate", "Comemoração", "Celebrate"), ("shy", "Timidez", "Shy"),
            ("cool", "Cool Charm V2", "Cool Charm V2")
        })
            gestureMenu.Items.Add(L(pt, english), null, (_, _) => face.Gesture(key));
        var gestures = Theme.IconButton(L("Expressões do NIX", "NIX expressions"), FluentIcon.Favorite,
            () => gestureMenu.Show(Cursor.Position));
        faceHost.Resize += (_, _) => gestures.Location = new Point(Math.Max(2, faceHost.ClientSize.Width - 45), 5);
        faceHost.Controls.Add(gestures);
        gestures.BringToFront();
    }

    private void BuildNavigation()
    {
        var mark = new PictureBox { Image = Icon?.ToBitmap(), Size = new(27, 27), SizeMode = PictureBoxSizeMode.Zoom };
        var brand = Theme.Label("NIX Code");
        brand.Font = Theme.Subtitle;
        brand.Margin = new Padding(5, 3, 0, 0);
        var badge = Theme.Row(mark, brand);
        badge.Padding = new Padding(15, 12, 8, 11);
        badge.MouseDown += (_, e) => { if (e.Button == MouseButtons.Left) DarkTitleBar.Drag(Handle); };
        brand.MouseDown += (_, e) => { if (e.Button == MouseButtons.Left) DarkTitleBar.Drag(Handle); };

        var create = RailButton(L("Novo chat", "New chat"), NewChat, icon: FluentIcon.Add);
        create.Tone = ButtonTone.Surface;
        var choose = RailButton(L("Abrir workspace", "Open workspace"), PickWorkspace, icon: FluentIcon.Folder);
        var tasks = RailButton(L("Tarefas", "Tasks"), () => ToggleTools(1), icon: FluentIcon.Task);
        var searchBox = new RoundedSurface { Dock = DockStyle.Fill, Radius = Theme.ControlRadius, Stroke = true };
        var searchWrap = new Panel { Dock = DockStyle.Top, Height = 41, Padding = new Padding(10, 3, 10, 4) };
        searchWrap.Controls.Add(searchBox);
        var searchIcon = Theme.IconButton(L("Pesquisar conversas", "Search conversations"), FluentIcon.Find, () => searchChats.Focus());
        searchIcon.Dock = DockStyle.Left;
        searchIcon.Width = 33;
        searchBox.Padding = new Padding(0, 1, 8, 0);
        searchChats.BorderStyle = BorderStyle.None;
        searchChats.PlaceholderText = L("Pesquisar conversas", "Search conversations");
        searchChats.AccessibleName = searchChats.PlaceholderText;
        var searchField = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Control, Padding = new Padding(0, 6, 0, 0) };
        searchChats.Dock = DockStyle.Top;
        searchChats.TextChanged += (_, _) => Guard(RenderChats);
        searchField.Controls.Add(searchChats);
        searchBox.Controls.Add(searchField);
        searchBox.Controls.Add(searchIcon);

        account.Tone = ButtonTone.Avatar;
        account.TextAlign = ContentAlignment.MiddleLeft;
        var accountMenu = Theme.Menu();
        accountMenu.Items.Add(L("Perfil e sobre", "Profile and about"), null, (_, _) => Guard(() => EditSettings(profile: true)));
        accountMenu.Items.Add(L("Configurações e personalização", "Settings and personalization"), null, (_, _) => Guard(EditSettings));
        accountMenu.Items.Add(L("Modelos e provedores", "Models and providers"), null, (_, _) => Guard(EditSettings));
        accountMenu.Items.Add(L("Atualizações e diagnóstico", "Updates and diagnostics"), null, (_, _) => Guard(() => EditSettings(false, section: 5)));
        account.Click += (_, _) => accountMenu.Show(account, new Point(0, 0), ToolStripDropDownDirection.AboveRight);
        idleControls.Add(account);
        var bottom = new Panel { Dock = DockStyle.Bottom, Height = 83, Padding = new Padding(10, 4, 10, 8) };
        account.Dock = DockStyle.Bottom;
        account.Height = 34;
        account.AutoSize = false;
        var settings = RailButton(L("Configurações", "Settings"), EditSettings, icon: FluentIcon.Settings);
        settings.Dock = DockStyle.Top;
        bottom.Controls.Add(account);
        bottom.Controls.Add(settings);

        navigation.Controls.Add(chatLinks);
        navigation.Controls.Add(InsetRail(tasks));
        navigation.Controls.Add(InsetRail(choose));
        navigation.Controls.Add(searchWrap);
        navigation.Controls.Add(InsetRail(create));
        navigation.Controls.Add(badge);
        navigation.Controls.Add(bottom);
        chatLinks.Resize += (_, _) => ResizeChatLinks();
        idleControls.Add(chatLinks);
    }

    private void ResizeChatLinks()
    {
        var width = Math.Max(32, chatLinks.ClientSize.Width - chatLinks.Padding.Horizontal -
            SystemInformation.VerticalScrollBarWidth);
        chatLinks.SuspendLayout();
        foreach (var button in chatLinks.Controls.OfType<FluentButton>()) button.Width = width;
        chatLinks.ResumeLayout();
    }

    private static Panel InsetRail(Control button)
    {
        var row = new Panel { Dock = DockStyle.Top, Height = 37, Padding = new Padding(10, 1, 10, 2) };
        button.Dock = DockStyle.Fill;
        row.Controls.Add(button);
        return row;
    }

    private void BuildComposer()
    {
        var box = new RoundedSurface { Dock = DockStyle.Fill, Stroke = true, Padding = new(12, 11, 10, 8) };
        composer.Padding = new Padding(5, 0, 5, 12);
        composer.Controls.Add(box);
        taskInput.Dock = DockStyle.Fill;
        taskInput.Multiline = true;
        taskInput.MaxLength = 6000;
        taskInput.ScrollBars = ScrollBars.Vertical;
        taskInput.BorderStyle = BorderStyle.None;
        taskInput.BackColor = Theme.Control;
        taskInput.Font = Theme.Input;
        taskInput.AccessibleName = L("Envie uma mensagem ao NIX", "Message NIX");
        var placeholder = Theme.Label(L("Envie uma mensagem ao NIX…", "Message NIX…"), true);
        placeholder.Location = new Point(1, 1);
        placeholder.Margin = Padding.Empty;
        placeholder.Cursor = Cursors.IBeam;
        placeholder.Click += (_, _) => taskInput.Focus();
        taskInput.KeyDown += (_, e) =>
        {
            if (e.Control && e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; _ = StartAsync(); }
        };
        taskInput.TextChanged += (_, _) =>
        {
            var lines = taskInput.GetLineFromCharIndex(taskInput.TextLength) + 1;
            composer.Height = 127 + 20 * Math.Clamp(lines - 2, 0, 4);
            placeholder.Visible = taskInput.TextLength == 0;
            if (job is null) face.Interact();
        };
        var field = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Control };
        field.Controls.Add(taskInput);
        field.Controls.Add(placeholder);
        placeholder.BringToFront();
        var attach = Theme.IconButton(L("Anexar arquivo", "Attach file"), FluentIcon.Attach, () => Guard(AttachFile));
        var lookup = Theme.IconButton(L("Pesquisar na Wikipédia", "Search Wikipedia"), FluentIcon.Globe,
            () => _ = SearchFromComposerAsync());
        var pickFolder = Theme.IconButton(L("Selecionar workspace", "Choose workspace"), FluentIcon.Folder,
            () => Guard(PickWorkspace));
        idleControls.AddRange([attach, lookup, pickFolder, modelPicker, sessionPicker]);
        var actions = Theme.Row(attach, lookup, pickFolder, modelPicker, sessionPicker);
        actions.Dock = DockStyle.Fill;
        actions.AutoSize = false;
        actions.Padding = new(0, 3, 0, 0);
        sessionPicker.Text = L("Sessão", "Session");
        var sessionMenu = Theme.Menu();
        sessionPicker.Click += (_, _) =>
        {
            sessionMenu.Items.Clear();
            AddChoice(sessionMenu, mode, L("Modo", "Mode"));
            AddChoice(sessionMenu, permission, L("Permissões", "Permissions"));
            sessionMenu.Items.Add(new ToolStripSeparator());
            sessionMenu.Items.Add(pinChat.Text, null, (_, _) => Guard(TogglePin)).Enabled = pinChat.Enabled;
            sessionMenu.Items.Add(resumeTask.Text, null, (_, _) => _ = StartAsync(true)).Enabled = resumeTask.Enabled;
            sessionMenu.Show(sessionPicker, new Point(0, 0), ToolStripDropDownDirection.AboveRight);
        };
        modelPicker.AutoSize = false;
        modelPicker.Width = 134;
        var menu = Theme.Menu();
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
            menu.Items.Add(L("Configurar modelos", "Configure models"), null, (_, _) => Guard(EditSettings));
            menu.Show(modelPicker, new Point(0, 0), ToolStripDropDownDirection.AboveRight);
        };
        pinChat.Text = L("Fixar conversa", "Pin conversation");
        resumeTask.Text = L("Retomar tarefa", "Resume task");
        var contextRow = Theme.Row(workspaceLabel);
        contextRow.Dock = DockStyle.Top;
        contextRow.Padding = new(0, 0, 2, 6);
        workspaceLabel.Margin = new Padding(1, 0, 4, 1);
        workspaceLabel.Font = Theme.Small;
        sendButton = Theme.IconButton(L("Enviar mensagem", "Send message"), FluentIcon.SendFill,
            () => _ = StartAsync(), true);
        idleControls.Add(sendButton);
        stop.Visible = false;
        var buttons = Theme.Row(sendButton, stop);
        buttons.Dock = DockStyle.Right;
        buttons.Padding = new(3, 3, 0, 0);
        var toolbar = new Panel { Dock = DockStyle.Bottom, Height = 44, BackColor = Theme.Control };
        toolbar.Controls.Add(actions);
        toolbar.Controls.Add(buttons);
        box.Controls.Add(field);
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

    private void EnableDarkTabs()
    {
        tabs.DrawMode = TabDrawMode.OwnerDrawFixed;
        tabs.ItemSize = new Size(88, 31);
        tabs.DrawItem += (_, e) =>
        {
            var selection = e.Index == tabs.SelectedIndex;
            using var surface = new SolidBrush(selection ? Theme.Control : Theme.Panel);
            e.Graphics.FillRectangle(surface, e.Bounds);
            TextRenderer.DrawText(e.Graphics, tabs.TabPages[e.Index].Text, Theme.Sans, e.Bounds,
                selection ? Theme.Gold : Theme.Muted, TextFormatFlags.VerticalCenter |
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.EndEllipsis);
        };
    }

    private void ApplyPaneWidths()
    {
        toolsPane.Width = Math.Clamp(ClientSize.Width / 3, 315, 500);
        if (railTimer.Enabled) return;
        navigation.Width = RailWidth;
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
        options.Save();
        if (options.ReducedMotion || Theme.HighContrast) { ApplyPaneWidths(); return; }
        railFrom = navigation.Visible ? navigation.Width : 0;
        railTo = options.ShowSidebar ? RailWidth : 0;
        navigation.Width = Math.Max(1, railFrom);
        navigation.Visible = true;
        railStart = Environment.TickCount64;
        railTimer.Start();
    }

    private void AnimateRail()
    {
        var p = Math.Clamp((Environment.TickCount64 - railStart) / 150.0, 0, 1);
        navigation.Width = Math.Max(1, (int)Math.Round(railFrom + (railTo - railFrom) * (1 - Math.Pow(1 - p, 3))));
        if (p < 1) return;
        railTimer.Stop();
        ApplyPaneWidths();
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

    private FluentButton RailButton(string caption, Action action, bool register = true, FluentIcon icon = FluentIcon.None)
    {
        var button = register ? IdleButton(caption, action, icon: icon) : Theme.Button(caption, action, icon: icon);
        button.AutoSize = false;
        button.Size = new Size(Math.Max(125, RailWidth - 27), 34);
        button.TextAlign = ContentAlignment.MiddleLeft;
        button.Margin = new Padding(0, 2, 0, 2);
        return button;
    }

    protected override bool ProcessCmdKey(ref System.Windows.Forms.Message msg, Keys keyData)
    {
        if (keyData == (Keys.Control | Keys.L)) { taskInput.Focus(); return true; }
        if (keyData == (Keys.Control | Keys.K))
        {
            if (!navigation.Visible) ToggleNavigation();
            searchChats.Focus();
            return true;
        }
        return base.ProcessCmdKey(ref msg, keyData);
    }
}
