using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly Panel navigation = new() { Dock = DockStyle.Left, Width = 267, BackColor = Theme.Panel };
    private readonly Panel navRail = new() { Dock = DockStyle.Left, Width = 55, BackColor = Theme.Panel };
    private readonly ScrollViewport chatViewport = new() { BackColor = Theme.Panel };
    private readonly Panel titleBand = new() { Dock = DockStyle.Top, Height = 11, BackColor = Theme.Panel };
    private bool micaBand;
    private readonly Panel threadHeader = new() { Dock = DockStyle.Top, Height = 64, BackColor = Theme.Canvas };
    private readonly Panel toolsPane = new() { Dock = DockStyle.Right, Width = 445, BackColor = Theme.Panel };
    private readonly FlowLayoutPanel chatLinks = new()
    {
        WrapContents = false, FlowDirection = FlowDirection.TopDown, BackColor = Theme.Panel,
        Padding = new(7, 8, 2, 8)
    };
    private readonly TextBox searchChats = Theme.Field();
    private readonly FluentButton account = Theme.Button("", () => { }, icon: FluentIcon.Person);
    private readonly FluentButton modelPicker = Theme.Button("", () => { });
    private readonly FluentButton sessionPicker = Theme.Button("", () => { }, icon: FluentIcon.Shield);
    private Button? sendButton;
    private readonly Button pinChat = Theme.Button("", () => { }, icon: FluentIcon.Pin);
    private readonly Button resumeTask = Theme.Button("", () => { }, icon: FluentIcon.Refresh);
    private readonly Label title = Theme.Label("");
    private readonly Label activityHint = new()
    {
        Dock = DockStyle.Top, Height = 19, TextAlign = ContentAlignment.MiddleCenter,
        ForeColor = Theme.Muted, Font = Theme.Small
    };
    private readonly Panel faceHost = new() { BackColor = Theme.Canvas };
    private readonly Panel readingColumn = new() { Dock = DockStyle.Fill, BackColor = Theme.Canvas };
    private readonly Panel composer = new() { Dock = DockStyle.Bottom, Height = 127, BackColor = Theme.Canvas };
    private readonly System.Windows.Forms.Timer railTimer = new() { Interval = 15 };
    private long railStart;
    private int railFrom;
    private int railTo;
    private bool focusSearchAfterOpening;
    private int Ui(int pixels) => LogicalToDeviceUnits(pixels);
    private int RailWidth => Ui(267);

    private void BuildLayout()
    {
        BuildNavigation();
        conversationView.SetLanguage(en);
        face.WheelRequested += conversationView.Wheel;
        titleBand.Paint += (_, e) => { if (micaBand) DarkTitleBar.ClearGlass(e.Graphics, titleBand.ClientRectangle); };
        titleBand.MouseDown += (_, e) => { if (e.Button == MouseButtons.Left) DarkTitleBar.Drag(Handle); };
        railTimer.Tick += (_, _) => AnimateRail();
        FormClosed += (_, _) => railTimer.Dispose();
        var details = Theme.IconButton(L("Abrir ou recolher ferramentas", "Toggle tools panel"), FluentIcon.Pane, () => ToggleTools(1));
        var threadMenu = Theme.Menu();
        var tools = Theme.IconButton(L("Mais ações da conversa", "More conversation actions"),
            FluentIcon.Options, () => { });
        tools.Click += (_, _) =>
        {
            threadMenu.Items.Clear();
            threadMenu.Items.Add(L("Arquivos do projeto", "Project files"), null, (_, _) => ToggleTools(0));
            threadMenu.Items.Add(pinChat.Text, null, (_, _) => Guard(TogglePin)).Enabled = pinChat.Enabled;
            threadMenu.Items.Add(resumeTask.Text, null, (_, _) => _ = StartAsync(true)).Enabled = resumeTask.Enabled;
            threadMenu.Show(tools, new Point(0, tools.Height));
        };
        var headerTools = Theme.Row(tools, details);
        headerTools.Dock = DockStyle.Right;
        var workspaceIcon = Theme.IconButton(L("Arquivos do projeto", "Project files"), FluentIcon.Folder, () => ToggleTools(0));
        title.Font = Theme.Semibold;
        title.MaximumSize = new Size(Ui(390), Ui(28));
        title.AutoEllipsis = true;
        title.Margin = new Padding(Ui(2), Ui(12), Ui(5), 0);
        var header = Theme.Row(workspaceIcon, title);
        header.Padding = new Padding(Ui(15), Ui(9), Ui(5), 0);
        headerTools.Padding = new Padding(0, Ui(9), Ui(12), 0);
        header.Dock = DockStyle.Left;
        var top = threadHeader;
        top.Controls.Add(header);
        top.Controls.Add(headerTools);
        top.Resize += (_, _) => title.MaximumSize = new Size(
            Math.Clamp(top.ClientSize.Width - headerTools.Width - workspaceIcon.Width - Ui(48), Ui(70), Ui(390)), Ui(28));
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
            SizeReadingColumn(centered.ClientSize.Width);
            RoundConversationCorner(centered);
        };
        DpiChanged += (_, _) =>
        {
            SizeReadingColumn(centered.ClientSize.Width);
            ResizeChatLinks();
            RefreshWindowMaterial();
        };
        Controls.Add(centered);
        Controls.Add(toolsPane);
        Controls.Add(navigation);
        Controls.Add(navRail);
        Controls.Add(titleBand);
    }

    private void RefreshWindowMaterial()
    {
        if (!IsHandleCreated) return;
        titleBand.Height = Ui(11);
        micaBand = DarkTitleBar.ExposeBand(Handle, titleBand.Height);
        titleBand.Invalidate();
    }

    private void SizeReadingColumn(int width)
    {
        threadHeader.Height = Ui(64);
        var limit = Math.Clamp((int)Math.Round(ClientSize.Width * 890.0 / 1914), Ui(590), Ui(890));
        var pad = Math.Max(Ui(12), (width - limit) / 2);
        readingColumn.Padding = new Padding(pad, 0, pad, 0);
        modelPicker.Width = width - pad * 2 < Ui(460) ? Ui(85) : Ui(134);
    }

    private void RoundConversationCorner(Panel panel)
    {
        var size = panel.ClientSize;
        var radius = Ui(14);
        if (size.Width <= radius * 2 || size.Height <= radius * 2) return;
        using var outline = new GraphicsPath();
        outline.AddArc(0, 0, radius * 2, radius * 2, 180, 90);
        outline.AddLine(radius, 0, size.Width, 0);
        outline.AddLine(size.Width, 0, size.Width, size.Height);
        outline.AddLine(size.Width, size.Height, 0, size.Height);
        outline.CloseFigure();
        var previous = panel.Region;
        panel.Region = new Region(outline);
        previous?.Dispose();
    }

    private void BuildFaceSlot()
    {
        var footer = new Panel { Dock = DockStyle.Bottom, Height = Ui(73), BackColor = Theme.Canvas };
        stateLabel.Dock = DockStyle.Top;
        stateLabel.Height = Ui(23);
        stateLabel.AutoSize = false;
        stateLabel.Font = Theme.Sans;
        stateLabel.TextAlign = ContentAlignment.MiddleCenter;
        activityHint.Height = Ui(19);
        var show = Theme.Button(L("Detalhes da atividade", "Activity details"), () => ToggleTools(1));
        show.AccessibleName = L("Expandir etapas", "Expand activity");
        show.Dock = DockStyle.Bottom;
        show.AutoSize = false;
        show.Height = Ui(29);
        show.ForeColor = Theme.Muted;
        show.Font = Theme.Small;
        footer.Controls.Add(activityHint);
        footer.Controls.Add(stateLabel);
        footer.Controls.Add(show);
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

        BuildCompactRail();
        var create = RailButton(L("Novo chat", "New chat"), NewChat, icon: FluentIcon.Compose);
        var choose = RailButton(L("Projetos", "Projects"), PickWorkspace, icon: FluentIcon.Folder);
        var tasks = RailButton(L("Tarefas", "Tasks"), () => ToggleTools(1), icon: FluentIcon.Task);
        var searchBox = new RoundedSurface { Dock = DockStyle.Fill, Radius = Theme.ControlRadius, Fill = Theme.Panel };
        var searchWrap = new Panel { Dock = DockStyle.Top, Height = 41, Padding = new Padding(10, 3, 10, 4) };
        searchWrap.Controls.Add(searchBox);
        var searchIcon = Theme.IconButton(L("Pesquisar conversas", "Search conversations"), FluentIcon.Find, () => searchChats.Focus());
        searchIcon.Dock = DockStyle.Left;
        searchIcon.Width = 33;
        searchBox.Padding = new Padding(0, 1, 8, 0);
        searchChats.BorderStyle = BorderStyle.None;
        searchChats.BackColor = Theme.Panel;
        searchChats.PlaceholderText = L("Pesquisar", "Search");
        searchChats.AccessibleName = searchChats.PlaceholderText;
        var searchField = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Panel, Padding = new Padding(0, 8, 0, 0) };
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
        var bottom = new Panel { Dock = DockStyle.Bottom, Height = Ui(95), Padding = new Padding(7, 4, 10, 8) };
        account.Dock = DockStyle.Bottom;
        account.Height = Ui(53);
        account.Subtitle = L("Perfil local", "Local profile");
        account.AutoSize = false;
        var settings = RailButton(L("Configurações", "Settings"), EditSettings, icon: FluentIcon.Settings);
        settings.Dock = DockStyle.Top;
        bottom.Controls.Add(account);
        bottom.Controls.Add(settings);

        chatViewport.Attach(chatLinks);
        navigation.Controls.Add(chatViewport);
        navigation.Controls.Add(InsetRail(choose));
        navigation.Controls.Add(InsetRail(tasks));
        navigation.Controls.Add(searchWrap);
        navigation.Controls.Add(InsetRail(create));
        navigation.Controls.Add(badge);
        navigation.Controls.Add(bottom);
        chatViewport.Resize += (_, _) => ResizeChatLinks();

    }

    private void BuildCompactRail()
    {
        var buttons = new FlowLayoutPanel
        {
            Dock = DockStyle.Top, Height = Ui(210), Padding = new Padding(Ui(7), Ui(9), 0, 0),
            FlowDirection = FlowDirection.TopDown, WrapContents = false, BackColor = Theme.Panel
        };
        var home = Theme.IconButton(L("Alternar barra lateral", "Toggle sidebar"), FluentIcon.Home, ToggleNavigation);
        home.Tone = ButtonTone.Surface;
        home.Selected = true;
        var folders = Theme.IconButton(L("Abrir workspace", "Open workspace"), FluentIcon.Folder, PickWorkspace);
        var jobs = Theme.IconButton(L("Tarefas", "Tasks"), FluentIcon.Task, () => ToggleTools(1));
        var chats = Theme.IconButton(L("Pesquisar conversas", "Search conversations"), FluentIcon.Chat, FocusChatSearch);
        foreach (var item in new[] { home, folders, jobs, chats })
        {
            item.Size = new Size(Ui(39), Ui(39));
            item.Margin = new Padding(0, 0, 0, Ui(9));
            buttons.Controls.Add(item);
        }
        idleControls.Add(folders);
        navRail.Controls.Add(buttons);
    }

    private void ResizeChatLinks()
    {
        var width = Math.Max(32, chatViewport.ViewWidth - chatLinks.Padding.Horizontal - Ui(2));
        var height = chatLinks.Padding.Vertical;
        chatLinks.SuspendLayout();
        foreach (Control row in chatLinks.Controls)
        {
            if (row is FluentButton) row.Width = width;
            height += Math.Max(row.Height, row.GetPreferredSize(Size.Empty).Height) + row.Margin.Vertical;
        }
        chatViewport.SetExtent(height);
        chatLinks.ResumeLayout();
    }

    private Panel InsetRail(Control button)
    {
        var row = new Panel { Dock = DockStyle.Top, Height = Ui(41), Padding = new Padding(7, 1, 12, 2) };
        button.Dock = DockStyle.Fill;
        row.Controls.Add(button);
        return row;
    }

    private void BuildComposer()
    {
        var box = new RoundedSurface
        {
            Dock = DockStyle.Fill, Stroke = true, StrokeColor = Theme.ComposerStroke,
            Radius = 25, Padding = new(Ui(16), Ui(13), Ui(13), Ui(8))
        };
        var foot = new Label
        {
            Dock = DockStyle.Bottom, Height = Ui(23), TextAlign = ContentAlignment.MiddleCenter,
            ForeColor = Theme.Muted, Font = Theme.Small, Text = "NIX Code"
        };
        composer.Height = Ui(122);
        composer.Padding = new Padding(0, 0, 0, Ui(6));
        composer.Controls.Add(box);
        composer.Controls.Add(foot);
        taskInput.Dock = DockStyle.Fill;
        taskInput.Multiline = true;
        taskInput.MaxLength = 6000;
        taskInput.ScrollBars = ScrollBars.None;
        taskInput.BorderStyle = BorderStyle.None;
        taskInput.BackColor = Theme.Control;
        taskInput.Font = Theme.Input;
        taskInput.AccessibleName = L("Envie uma mensagem ao NIX", "Message NIX");
        var placeholder = Theme.Label(L("Trabalhe com o NIX…", "Work with NIX…"), true);
        placeholder.Location = new Point(1, 1);
        placeholder.Margin = Padding.Empty;
        placeholder.Cursor = Cursors.IBeam;
        placeholder.Click += (_, _) => taskInput.Focus();
        taskInput.KeyDown += (_, e) =>
        {
            if (e.Control && e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; _ = StartAsync(); }
        };
        void FitComposer()
        {
            var lines = taskInput.GetLineFromCharIndex(taskInput.TextLength) + 1;
            composer.Height = Ui(122 + 19 * Math.Clamp(lines - 2, 0, 5));
        }
        taskInput.TextChanged += (_, _) =>
        {
            FitComposer();
            placeholder.Visible = taskInput.TextLength == 0;
            if (job is null) face.Interact();
        };
        taskInput.SizeChanged += (_, _) => FitComposer();
        var field = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Control };
        field.Controls.Add(taskInput);
        field.Controls.Add(placeholder);
        placeholder.BringToFront();
        var attach = Theme.IconButton(L("Anexar arquivo", "Attach file"), FluentIcon.Add, () => Guard(AttachFile));
        idleControls.AddRange([attach, modelPicker, sessionPicker]);
        var actions = Theme.Row(attach, sessionPicker);
        actions.Dock = DockStyle.Left;
        actions.Padding = new(0, 3, 0, 0);
        sessionPicker.Text = L("Permissões", "Permissions");
        sessionPicker.AutoSize = false;
        sessionPicker.Width = Ui(135);
        var sessionMenu = Theme.Menu();
        sessionPicker.Click += (_, _) =>
        {
            sessionMenu.Items.Clear();
            AddChoice(sessionMenu, mode, L("Modo", "Mode"));
            AddChoice(sessionMenu, permission, L("Permissões", "Permissions"));
            sessionMenu.Items.Add(new ToolStripSeparator());
            sessionMenu.Items.Add(L("Pesquisar na Wikipédia", "Search Wikipedia"), null, (_, _) => _ = SearchFromComposerAsync());
            sessionMenu.Items.Add(L("Selecionar workspace", "Choose workspace"), null, (_, _) => Guard(PickWorkspace));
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
        sendButton = Theme.IconButton(L("Enviar mensagem", "Send message"), FluentIcon.SendUp,
            () => _ = StartAsync(), true);
        idleControls.Add(sendButton);
        stop.Visible = false;
        sendButton.Size = stop.Size = new Size(Ui(36), Ui(36));
        var buttons = Theme.Row(modelPicker, sendButton, stop);
        buttons.Dock = DockStyle.Right;
        buttons.Padding = new(3, 3, 0, 0);
        var toolbar = new Panel { Dock = DockStyle.Bottom, Height = Ui(44), BackColor = Theme.Control };
        toolbar.Controls.Add(actions);
        toolbar.Controls.Add(buttons);
        box.Controls.Add(field);
        box.Controls.Add(toolbar);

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
        Theme.StyleSubmenu(group);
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
        navRail.Width = Ui(55);
        toolsPane.Width = Math.Min(Math.Clamp(ClientSize.Width / 3, Ui(210), Ui(445)),
            Math.Max(Ui(160), ClientSize.Width - navRail.Width - Ui(335)));
        if (railTimer.Enabled) return;
        navigation.Width = SidebarWidth;
        navigation.Visible = options.ShowSidebar && CanExpandSidebar();
    }

    private int SidebarWidth => ClientSize.Width < Ui(800) ? Ui(195) :
        Math.Clamp((int)Math.Round(ClientSize.Width * 322.0 / 1914) - navRail.Width, Ui(188), RailWidth);

    private bool CanExpandSidebar() => !toolsPane.Visible ||
        ClientSize.Width >= navRail.Width + SidebarWidth + toolsPane.Width + Ui(350);

    private void ToggleNavigation()
    {
        if (!CanExpandSidebar())
        {
            toolsPane.Visible = false;
            options.ShowTools = false;
            options.ShowSidebar = true;
        }
        else options.ShowSidebar = !options.ShowSidebar;
        options.Save();
        if (options.ReducedMotion || Theme.HighContrast) { ApplyPaneWidths(); return; }
        railFrom = navigation.Visible ? navigation.Width : 0;
        railTo = options.ShowSidebar ? SidebarWidth : 0;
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
        if (!focusSearchAfterOpening) return;
        focusSearchAfterOpening = false;
        if (navigation.Visible) searchChats.Focus();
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
        button.Size = new Size(Math.Max(125, RailWidth - Ui(24)), Ui(39));
        button.TextAlign = ContentAlignment.MiddleLeft;
        button.Margin = new Padding(0, 2, 0, 2);
        return button;
    }

    private void FocusChatSearch()
    {
        if (!navigation.Visible) ToggleNavigation();
        if (railTimer.Enabled)
            focusSearchAfterOpening = true;
        else if (navigation.Visible)
            searchChats.Focus();
    }

    protected override bool ProcessCmdKey(ref System.Windows.Forms.Message msg, Keys keyData)
    {
        if (keyData == (Keys.Control | Keys.L)) { taskInput.Focus(); return true; }
        if (keyData == (Keys.Control | Keys.K)) { FocusChatSearch(); return true; }
        return base.ProcessCmdKey(ref msg, keyData);
    }
}
