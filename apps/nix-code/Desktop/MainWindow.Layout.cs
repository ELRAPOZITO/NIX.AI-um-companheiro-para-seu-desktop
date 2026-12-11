using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly Panel conversationPage = new() { Dock = DockStyle.Fill, BackColor = Theme.Canvas };
    private readonly Panel chatNavigation = new() { Dock = DockStyle.Fill, BackColor = Theme.Panel };
    private SettingsView? settingsView;
    private bool closeAfterSettings;
    private bool collapseSettingsNavigation;
    private readonly Panel navigation = new() { Dock = DockStyle.Left, Width = 267, BackColor = Theme.Panel };
    private readonly Panel navRail = new() { Dock = DockStyle.Left, Width = 55, BackColor = Theme.Panel };
    private readonly ScrollViewport chatViewport = new() { BackColor = Theme.Panel };
    private readonly Panel sideArea = new() { Dock = DockStyle.Left, BackColor = Theme.Panel };
    private readonly Panel sideDivider = new() { Dock = DockStyle.Right, Width = 4, BackColor = Theme.Panel, Cursor = Cursors.VSplit };
    private readonly Panel searchWrap = new() { Dock = DockStyle.Top, Height = 34, Visible = false };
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
    private bool NarrowWindow => ClientSize.Width < Ui(640);
    private Label? navigationBrand;
    private Panel? brandBar;
    private FluentButton? activityDetails;
    private FluentButton? faceGestures;
    private ContextMenuStrip? gesturesMenu;

    private void BuildLayout()
    {
        BuildNavigation();
        conversationView.SetLanguage(en);
        face.WheelRequested += conversationView.Wheel;
        BuildTitleMenu();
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
            if (!details.Visible)
                threadMenu.Items.Add(L("Detalhes da atividade", "Activity details"), null, (_, _) => ToggleTools(1));
            if (faceGestures?.Visible == false)
                threadMenu.Items.Add(L("Expressões do NIX", "NIX expressions"), null, (_, _) =>
                    BeginInvoke(() => gesturesMenu?.Show(tools, new Point(0, tools.Height))));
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
        top.Resize += (_, _) =>
        {
            var small = top.ClientSize.Width < Ui(420);
            details.Visible = !small;
            workspaceIcon.Size = tools.Size = new Size(Ui(small ? 28 : 38), Ui(36));
            workspaceIcon.MinimumSize = tools.MinimumSize = new Size(0, 0);
            header.Padding = new Padding(Ui(small ? 7 : 15), Ui(small ? 6 : 9), Ui(3), 0);
            headerTools.Padding = new Padding(0, Ui(small ? 6 : 9), Ui(small ? 5 : 12), 0);
            title.Margin = new Padding(Ui(2), Ui(small ? 10 : 12), Ui(4), 0);
            title.MaximumSize = new Size(Math.Clamp(top.ClientSize.Width - headerTools.Width - workspaceIcon.Width -
                header.Padding.Horizontal - Ui(12), Ui(32), Ui(390)), Ui(28));
        };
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

        var centered = conversationPage;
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
        sideArea.Controls.Add(navigation);
        navigation.Dock = DockStyle.Fill;
        sideArea.Controls.Add(navRail);
        sideArea.Controls.Add(sideDivider);
        Controls.Add(sideArea);
        titleCommands.BringToFront();
    }

    private void RefreshWindowMaterial()
    {
        if (!IsHandleCreated) return;
        ResizeTitleMenu();
        micaBand = !fullScreen && DarkTitleBar.ExposeBand(Handle, TitleHeight);
        Invalidate(new Rectangle(0, 0, ClientSize.Width, TitleHeight), true);
    }

    private void SizeReadingColumn(int width)
    {
        var compact = width < Ui(435);
        threadHeader.Height = Ui(compact ? 53 : 64);
        conversationView.SetCompact(compact);
        UpdateIdleFaceControls();
        var limit = Math.Clamp((int)Math.Round(ClientSize.Width * 890.0 / 1914), Ui(590), Ui(890));
        var pad = Math.Max(Ui(compact ? 11 : 12), (width - limit) / 2);
        readingColumn.Padding = new Padding(pad, 0, pad, 0);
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
        activityDetails = show;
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

        var gestureMenu = gesturesMenu = Theme.Menu();
        foreach (var (key, pt, english) in new[]
        {
            ("wink", "Piscadinha", "Wink"), ("peace", "Sinal de paz", "Peace"), ("thumb", "Joinha", "Thumbs up"),
            ("wave", "Aceno", "Wave"), ("celebrate", "Comemoração", "Celebrate"), ("shy", "Timidez", "Shy"),
            ("cool", "Cool Charm V2", "Cool Charm V2")
        })
            gestureMenu.Items.Add(L(pt, english), null, (_, _) => face.Gesture(key));
        var gestures = faceGestures = Theme.IconButton(L("Expressões do NIX", "NIX expressions"), FluentIcon.Favorite,
            () => gestureMenu.Show(Cursor.Position));
        faceHost.Resize += (_, _) => gestures.Location = new Point(Math.Max(2, faceHost.ClientSize.Width - 45), 5);
        faceHost.Controls.Add(gestures);
        gestures.BringToFront();
    }

    private void UpdateIdleFaceControls()
    {
        var compact = threadHeader.Height == Ui(53);
        var idle = conversation.Count == 0 && job is null;
        if (activityDetails is { } details) details.Visible = !compact || !idle;
        if (faceGestures is { } gestures) gestures.Visible = !compact || !idle;
    }

    private void BuildNavigation()
    {
        var brand = navigationBrand = Theme.Label("NIX Code");
        brand.AutoSize = false;
        brand.Font = Theme.Subtitle;
        brand.Dock = DockStyle.Fill;
        brand.TextAlign = ContentAlignment.MiddleLeft;
        var badge = brandBar = new Panel { Dock = DockStyle.Top, Height = Ui(51), Padding = new Padding(Ui(11), 0, Ui(10), 0) };
        var search = Theme.IconButton(L("Pesquisar conversas", "Search conversations"), FluentIcon.Find, FocusChatSearch);
        search.Dock = DockStyle.Right;
        search.Width = Ui(26);
        search.MinimumSize = Size.Empty;
        var filter = Theme.IconButton(L("Filtrar conversas", "Filter conversations"), FluentIcon.Filter, () => { });
        filter.Dock = DockStyle.Right;
        filter.Width = Ui(26);
        filter.MinimumSize = Size.Empty;
        var filterMenu = Theme.Menu();
        foreach (var (archive, label) in new[] { (false, L("Conversas ativas", "Active chats")), (true, L("Arquivadas", "Archived")) })
        {
            filterMenu.Items.Add(label, null, (_, _) =>
            {
                showArchived = archive;
                chatListLimit = 8;
                Guard(RenderChats);
                chatViewport.ScrollTo(0);
            });
        }
        filterMenu.Opening += (_, _) =>
        {
            ((ToolStripMenuItem)filterMenu.Items[0]).Checked = !showArchived;
            ((ToolStripMenuItem)filterMenu.Items[1]).Checked = showArchived;
        };
        filter.Click += (_, _) => filterMenu.Show(filter, new Point(0, filter.Height));
        badge.Controls.Add(brand);
        badge.Controls.Add(search);
        badge.Controls.Add(filter);
        badge.Disposed += (_, _) => filterMenu.Dispose();

        BuildCompactRail();
        var create = RailButton(L("Novo chat", "New chat"), NewChat, icon: FluentIcon.Compose);
        var tasks = RailButton(L("Tarefas", "Tasks"), () => ToggleTools(1), icon: FluentIcon.Task);
        var searchBox = new RoundedSurface { Dock = DockStyle.Fill, Radius = Theme.ControlRadius, Fill = Theme.Panel };
        searchWrap.Padding = new Padding(Ui(11), 1, Ui(8), 1);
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
        searchChats.TextChanged += (_, _) => { chatListLimit = 8; Guard(RenderChats); chatViewport.ScrollTo(0); };
        searchChats.KeyDown += (_, e) =>
        {
            if (e.KeyCode != Keys.Escape) return;
            e.SuppressKeyPress = true;
            searchChats.Clear();
            searchWrap.Hide();
            search.Focus();
        };
        searchField.Controls.Add(searchChats);
        searchBox.Controls.Add(searchField);
        searchBox.Controls.Add(searchIcon);

        account.Tone = ButtonTone.Avatar;
        account.MonogramOnly = true;
        BuildProfileMenu();
        idleControls.Add(account);
        var bottom = new Panel { Dock = DockStyle.Bottom, Height = Ui(99), Padding = new Padding(Ui(6), 0, Ui(6), Ui(8)) };
        account.Dock = DockStyle.Bottom;
        account.Height = Ui(42);
        account.AutoSize = false;
        var settings = Theme.IconButton(L("Configurações", "Settings"), FluentIcon.Settings, () => Guard(EditSettings));
        settings.Dock = DockStyle.Top;
        settings.Height = Ui(39);
        idleControls.Add(settings);
        bottom.Controls.Add(account);
        bottom.Controls.Add(settings);
        navRail.Controls.Add(bottom);
        navRail.Paint += (_, e) =>
        {
            using var divider = new Pen(Color.FromArgb(85, Theme.Edge));
            var x = navRail.ClientSize.Width - 1;
            e.Graphics.DrawLine(divider, x, Ui(9), x, navRail.ClientSize.Height - Ui(9));
        };

        sideDivider.MouseDown += (_, e) =>
        {
            if (e.Button == MouseButtons.Left) sideDivider.Capture = true;
        };
        sideDivider.MouseMove += (_, _) =>
        {
            if (!sideDivider.Capture) return;
            var x = PointToClient(Cursor.Position).X - navRail.Width;
            options.SidebarWidth = Math.Clamp((int)Math.Round(x * 96.0 / DeviceDpi), 250, 300);
            ApplyPaneWidths();
        };
        sideDivider.MouseUp += (_, e) =>
        {
            if (e.Button != MouseButtons.Left) return;
            sideDivider.Capture = false;
            options.Save();
        };

        chatViewport.Attach(chatLinks);
        chatNavigation.Controls.Add(chatViewport);
        chatNavigation.Controls.Add(InsetRail(tasks));
        chatNavigation.Controls.Add(searchWrap);
        chatNavigation.Controls.Add(InsetRail(create));
        chatNavigation.Controls.Add(badge);
        navigation.Controls.Add(chatNavigation);

        chatViewport.Resize += (_, _) => ResizeChatLinks();

    }

    private void BuildCompactRail()
    {
        var buttons = new Panel { Dock = DockStyle.Top, Height = Ui(57), BackColor = Theme.Panel };
        var home = Theme.IconButton(L("Início", "Home"), FluentIcon.Home, GoHome);
        home.Tone = ButtonTone.Home;
        home.Selected = true;
        home.Size = new Size(Ui(39), Ui(39));
        home.Margin = Padding.Empty;
        buttons.Resize += (_, _) => home.Location = new Point((buttons.Width - home.Width) / 2, Ui(6));
        buttons.Controls.Add(home);
        navRail.Controls.Add(buttons);
    }

    private void ResizeChatLinks()
    {
        var width = Math.Max(32, chatViewport.ViewWidth - chatLinks.Padding.Horizontal - Ui(2));
        var height = chatLinks.Padding.Vertical;
        chatLinks.SuspendLayout();
        foreach (Control row in chatLinks.Controls)
        {
            if (row is not Label) row.Width = width;
            height += Math.Max(row.Height, row.GetPreferredSize(Size.Empty).Height) + row.Margin.Vertical;
        }
        chatViewport.SetExtent(height);
        chatLinks.ResumeLayout();
    }

    private Panel InsetRail(Control button)
    {
        var row = new Panel { Dock = DockStyle.Top, Height = Ui(36), Padding = new Padding(5, 1, 8, 1) };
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
        taskInput.ScrollBars = RichTextBoxScrollBars.None;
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
            if (e.Control && e.KeyCode == Keys.V || e.Shift && e.KeyCode == Keys.Insert)
            {
                e.SuppressKeyPress = true;
                Guard(PasteComposerText);
            }
        };
        void FitComposer()
        {
            var narrow = composer.ClientSize.Width < Ui(360);
            var lines = taskInput.GetLineFromCharIndex(taskInput.TextLength) + 1;
            composer.Height = Ui((narrow ? 112 : 122) + 19 * Math.Clamp(lines - 2, 0, 5));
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
            menu.Items.Add(L("Configurar modelos", "Configure models"), null, (_, _) => Guard(() => EditSettings(SettingsSection.Models)));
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
        void FitToolbar()
        {
            var width = composer.ClientSize.Width;
            var compact = width < Ui(360);
            var iconOnly = width < Ui(270);
            var sidePadding = Ui(compact ? 11 : 15);
            box.Padding = new Padding(sidePadding, Ui(compact ? 14 : 13), sidePadding, Ui(8));
            composer.Padding = new Padding(0, 0, 0, Ui(compact ? 12 : 6));
            foot.Visible = !compact;
            var keySize = Ui(compact ? 33 : 36);
            sendButton.Size = stop.Size = new Size(keySize, keySize);
            attach.Size = new Size(Ui(compact ? 25 : 38), keySize);
            attach.MinimumSize = Size.Empty;
            attach.Margin = new Padding(0, 1, Ui(compact ? 2 : 4), 1);
            sessionPicker.MinimumSize = Size.Empty;
            sessionPicker.Width = Ui(iconOnly ? 29 : compact ? 108 : 135);
            sessionPicker.Text = iconOnly ? "" : L("Permissões", "Permissions");
            sessionPicker.AccessibleName = L("Permissões", "Permissions");
            sessionPicker.Padding = new Padding(Ui(compact ? 2 : 10), 0, Ui(compact ? 2 : 10), 0);
            sessionPicker.Margin = new Padding(0, 1, 0, 1);
            modelPicker.MinimumSize = Size.Empty;
            modelPicker.Width = Ui(iconOnly ? 75 : compact ? 93 : width < Ui(460) ? 110 : 134);
            modelPicker.Padding = new Padding(Ui(compact ? 3 : 10), 0, Ui(compact ? 3 : 10), 0);
            modelPicker.Margin = new Padding(0, 1, Ui(compact ? 2 : 4), 1);
            modelPicker.TrailingGlyph = width >= Ui(280) ? FluentIcon.Down : FluentIcon.None;
            FitComposer();
        }
        composer.SizeChanged += (_, _) => FitToolbar();
        FitToolbar();
    }

    private void PasteComposerText() => taskInput.Paste(DataFormats.GetFormat(DataFormats.UnicodeText));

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
        navRail.Width = Ui(NarrowWindow ? 51 : 55);
        if (navigationBrand is { } brand) brand.Text = SidebarWidth < Ui(177) ? "NIX\nCode" : "NIX Code";
        if (brandBar is { } badge) badge.Height = Ui(NarrowWindow ? 65 : 51);
        toolsPane.Width = Math.Min(Math.Clamp(ClientSize.Width / 3, Ui(210), Ui(445)),
            Math.Max(Ui(160), ClientSize.Width - navRail.Width - Ui(335)));
        if (railTimer.Enabled) return;
        if (fullScreen && settingsView is null) { sideArea.Hide(); return; }
        sideArea.Show();
        var expand = settingsView is null ? options.ShowSidebar && CanExpandSidebar() : !collapseSettingsNavigation;
        var width = settingsView is null ? SidebarWidth : Math.Max(Ui(150), SidebarWidth);
        navigation.Visible = sideDivider.Visible = expand;
        sideArea.Width = navRail.Width + (expand ? width + sideDivider.Width : 0);
    }

    private int SidebarWidth => NarrowWindow
        ? Math.Clamp((int)Math.Round(ClientSize.Width * 0.30), Ui(105), Ui(192))
        : Math.Min(Ui(Math.Clamp(options.SidebarWidth, 250, 300)), Math.Max(Ui(145), ClientSize.Width - Ui(378)));

    private bool CanExpandSidebar() => !toolsPane.Visible ||
        ClientSize.Width >= navRail.Width + SidebarWidth + toolsPane.Width + Ui(350);

    private void ToggleNavigation()
    {
        if (settingsView is not null)
        {
            collapseSettingsNavigation = !collapseSettingsNavigation;
            ApplyPaneWidths();
            return;
        }
        if (!CanExpandSidebar())
        {
            toolsPane.Visible = false;
            options.ShowTools = false;
            options.ShowSidebar = true;
        }
        else options.ShowSidebar = !options.ShowSidebar;
        options.Save();
        if (options.ReducedMotion || Theme.HighContrast) { ApplyPaneWidths(); return; }
        railFrom = Math.Max(0, sideArea.Width - navRail.Width);
        railTo = options.ShowSidebar ? SidebarWidth + sideDivider.Width : 0;
        navigation.Visible = sideDivider.Visible = true;
        railStart = Environment.TickCount64;
        railTimer.Start();
    }

    private void AnimateRail()
    {
        var p = Math.Clamp((Environment.TickCount64 - railStart) / 150.0, 0, 1);
        sideArea.Width = navRail.Width + (int)Math.Round(railFrom + (railTo - railFrom) * (1 - Math.Pow(1 - p, 3)));
        if (p < 1) return;
        railTimer.Stop();
        ApplyPaneWidths();
        if (!focusSearchAfterOpening) return;
        focusSearchAfterOpening = false;
        if (navigation.Visible) ShowChatSearch();
    }

    private void ToggleTools(int tab)
    {
        if (settingsView is not null) return;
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
        button.Size = new Size(Math.Max(Ui(75), SidebarWidth - Ui(24)), Ui(39));
        button.TextAlign = ContentAlignment.MiddleLeft;
        button.Margin = new Padding(0, 2, 0, 2);
        return button;
    }

    private void FocusChatSearch()
    {
        if (settingsView is { } settings)
        {
            collapseSettingsNavigation = false;
            ApplyPaneWidths();
            settings.FocusSearch();
            return;
        }
        if (!navigation.Visible) ToggleNavigation();
        if (railTimer.Enabled)
            focusSearchAfterOpening = true;
        else if (navigation.Visible)
            ShowChatSearch();
    }

    private void ShowChatSearch()
    {
        searchWrap.Show();
        searchChats.Focus();
    }

    private void GoHome()
    {
        if (settingsView is { } settings)
        {
            settings.RequestClose();
            return;
        }
        if (toolsPane.Visible) SetToolsVisible(false);
        if (!fullScreen && !options.ShowSidebar) ToggleNavigation();
        taskInput.Focus();
    }

    protected override bool ProcessCmdKey(ref System.Windows.Forms.Message msg, Keys keyData)
    {
        if (keyData == (Keys.Control | Keys.Oemcomma)) { Guard(EditSettings); return true; }
        if (settingsView is { } settings)
        {
            if (keyData == Keys.Escape) { settings.RequestClose(); return true; }
            if (keyData is (Keys.Control | Keys.N) or (Keys.Control | Keys.L)
                or (Keys.Alt | Keys.Left) or (Keys.Alt | Keys.Right)) return true;
        }
        if (keyData == (Keys.Control | Keys.L)) { taskInput.Focus(); return true; }
        if (keyData == (Keys.Control | Keys.K)) { FocusChatSearch(); return true; }
        if (keyData == (Keys.Control | Keys.N) && job is null) { Guard(NewChat); return true; }
        if (keyData == (Keys.Alt | Keys.Left)) { Guard(() => NavigateChat(backChats, forwardChats)); return true; }
        if (keyData == (Keys.Alt | Keys.Right)) { Guard(() => NavigateChat(forwardChats, backChats)); return true; }
        if (keyData == Keys.F11) { ToggleFullScreen(); return true; }
        return base.ProcessCmdKey(ref msg, keyData);
    }
}
