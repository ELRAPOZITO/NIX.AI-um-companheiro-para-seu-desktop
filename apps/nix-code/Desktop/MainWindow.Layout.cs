using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly Panel conversationPage = new AmberContentPanel { Dock = DockStyle.Fill };
    private readonly Panel chatNavigation = new AmberSurfacePanel { Dock = DockStyle.Fill };
    private SettingsView? settingsView;
    private bool closeAfterSettings;
    private bool collapseSettingsNavigation;
    private readonly AmberSurfacePanel navigation = new(isSidebarRoot: true) { Dock = DockStyle.Left, Width = AmberTheme.SidebarWidth };
    private readonly Panel navRail = new AmberSurfacePanel { Dock = DockStyle.Left, Width = AmberTheme.RailWidth };
    private readonly ScrollViewport chatViewport = new ScrollViewport().WithColors(() => Theme.Panel);
    private readonly Panel sideArea = new AmberSurfacePanel(isSidebarRoot: true) { Dock = DockStyle.Left };
    private readonly Panel sideDivider = new AmberSurfacePanel { Dock = DockStyle.Right, Width = 4, Cursor = Cursors.VSplit };
    private readonly Panel searchWrap = new() { Dock = DockStyle.Top, Height = 34, Visible = false };
    private readonly Panel threadHeader = new AmberContentPanel { Dock = DockStyle.Top, Height = 64 };
    private readonly Panel toolsPane = new Panel { Dock = DockStyle.Right, Width = 445 }.WithColors(() => Theme.Panel);
    private readonly FlowLayoutPanel chatLinks = new AmberSurfaceFlowPanel()
    {
        WrapContents = false, FlowDirection = FlowDirection.TopDown,
        Padding = new(13, 5, 2, 8)
    }.WithColors(() => Theme.Panel);
    private readonly TextBox searchChats = Theme.Field();
    private readonly FluentButton account = Theme.Button("", () => { }, icon: FluentIcon.Person);
    private readonly FluentButton modelPicker = Theme.Button("", () => { });
    private readonly FluentButton sessionPicker = Theme.Button("", () => { }, icon: FluentIcon.Shield);
    private Button? sendButton;
    private readonly Button pinChat = Theme.Button("", () => { }, icon: FluentIcon.Pin);
    private readonly Button resumeTask = Theme.Button("", () => { }, icon: FluentIcon.Refresh);
    private readonly Label title = Theme.Label("");
    private readonly Label activityHint = new Label
    {
        Dock = DockStyle.Top, Height = 19, TextAlign = ContentAlignment.MiddleCenter,
        Font = Theme.Small
    }.WithColors(foreground: () => Theme.Muted);
    private readonly Panel faceHost = new AmberContentPanel();
    private readonly Panel readingColumn = new AmberContentPanel { Dock = DockStyle.Fill };
    private readonly Panel composer = new AmberContentPanel { Dock = DockStyle.Bottom, Height = 127 };
    private Action? FitComposer;
    private readonly System.Windows.Forms.Timer railTimer = new() { Interval = 15 };
    private long railStart;
    private int railFrom;
    private int railTo;
    private bool focusSearchAfterOpening;
    private bool navigationOverlayOpen;
    private bool wasCompact;
    private bool toolsStacked;
    private Control? overlayAnchor;
    private readonly List<Control> settingsTabStops = [];
    private int Ui(int pixels) => LogicalToDeviceUnits(pixels);
    private bool NarrowWindow => ClientSize.Width < Ui(AmberTheme.DockedBreakpoint);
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
        Application.AddMessageFilter(this);
        FormClosed += (_, _) => { railTimer.Dispose(); Application.RemoveMessageFilter(this); };
        var threadMenu = Theme.Menu();
        var tools = Theme.IconButton(L("Mais ações da conversa", "More conversation actions"),
            FluentIcon.Options, () => { });
        tools.Click += (_, _) =>
        {
            threadMenu.Items.Clear();
            threadMenu.Items.Add(L("Arquivos do projeto", "Project files"), null, (_, _) => ToggleTools(0));
            threadMenu.Items.Add(L("Detalhes da atividade", "Activity details"), null, (_, _) => ToggleTools(1));
            if (faceGestures?.Visible == false)
                threadMenu.Items.Add(L("Expressões do NIX", "NIX expressions"), null, (_, _) =>
                    BeginInvoke(() => gesturesMenu?.Show(tools, new Point(0, tools.Height))));
            threadMenu.Items.Add(pinChat.Text, null, (_, _) => Guard(TogglePin)).Enabled = pinChat.Enabled;
            threadMenu.Items.Add(resumeTask.Text, null, (_, _) => _ = StartAsync(true)).Enabled = resumeTask.Enabled;
            threadMenu.Show(tools, new Point(0, tools.Height));
        };
        var headerTools = Theme.Row(tools);
        headerTools.BackColor = Color.Transparent;
        headerTools.Dock = DockStyle.Right;
        title.Font = Theme.Sans;
        title.WithColors(foreground: () => Theme.Muted);
        title.MaximumSize = new Size(Ui(390), Ui(28));
        title.AutoEllipsis = true;
        title.Margin = new Padding(Ui(2), Ui(12), Ui(5), 0);
        var header = Theme.Row(title);
        header.BackColor = Color.Transparent;
        title.BackColor = Color.Transparent;
        header.Padding = new Padding(Ui(21), Ui(4), Ui(5), 0);
        headerTools.Padding = new Padding(0, Ui(7), Ui(11), 0);
        header.Dock = DockStyle.Left;
        var top = threadHeader;
        top.Controls.Add(header);
        top.Controls.Add(headerTools);
        top.Resize += (_, _) =>
        {
            var small = top.ClientSize.Width < Ui(420);
            tools.Size = new Size(Ui(small ? 28 : 38), Ui(36));
            tools.MinimumSize = Size.Empty;
            header.Padding = new Padding(Ui(small ? 12 : 21), Ui(4), Ui(3), 0);
            headerTools.Padding = new Padding(0, Ui(7), Ui(small ? 6 : 11), 0);
            title.Margin = new Padding(Ui(2), Ui(small ? 10 : 13), Ui(4), 0);
            title.MaximumSize = new Size(Math.Clamp(top.ClientSize.Width - headerTools.Width -
                header.Padding.Horizontal - Ui(12), Ui(32), Ui(390)), Ui(28));
        };
        top.MouseDown += (_, e) => { if (e.Button == MouseButtons.Left) DarkTitleBar.Drag(Handle); };

        BuildFaceSlot();

        tabs.AddPage(MakeTab(L("Projeto", "Project"), MakeExplorer()));
        tabs.AddPage(MakeTab(L("Etapas", "Activity"), activity));
        tabs.AddPage(MakeTab(L("Alterações", "Changes"), changes));
        tabs.AddPage(MakeTab("Terminal", MakeTerminal()));
        var fileButtonBar = Theme.Row(IdleButton(L("Salvar", "Save"), () => _ = SaveSelectedAsync(), icon: FluentIcon.Save),
            IdleButton(L("Fechar", "Close tab"), CloseEditor, icon: FluentIcon.Remove),
            Theme.IconButton(L("Buscar no arquivo", "Find in file"), FluentIcon.Find, FindInEditor),
            IdleButton("Diff", () => _ = UserGitAsync("diff"), icon: FluentIcon.Diff),
            IdleButton(L("Desfazer", "Undo"), () => _ = UndoAsync(), icon: FluentIcon.Undo));
        fileButtonBar.WrapContents = true;
        var fileActions = fileButtonBar.Controls.OfType<FluentButton>()
            .Where(button => button.Text.Length > 0)
            .Select(button => (Button: button, Caption: button.Text)).ToArray();
        foreach (var (button, caption) in fileActions)
        {
            button.AccessibleName = caption;
            Theme.Describe(button, caption);
        }
        fileButtonBar.SizeChanged += (_, _) =>
        {
            var iconOnly = fileButtonBar.Width < Ui(440);
            foreach (var (button, caption) in fileActions)
            {
                button.Text = iconOnly ? "" : caption;
                button.Padding = iconOnly ? Padding.Empty : new Padding(Ui(10), 0, Ui(10), 0);
            }
        };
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
            RoundConversationCorner(centered);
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
        foreach (var button in captionButtons) button.BringToFront();
    }

    private void RefreshWindowMaterial()
    {
        if (!IsHandleCreated) return;
        appliedTitleHeight = fullScreen ? 0 : TitleHeight;
        ResizeTitleMenu();
        if (!fullScreen) DarkTitleBar.ApplyMainFrame(Handle);
        Invalidate(new Rectangle(0, 0, ClientSize.Width, TitleHeight), true);
    }

    internal Rectangle ConversationBackdropBounds(Control surface)
    {
        if (settingsView is not null || !conversationPage.Visible) return Rectangle.Empty;
        for (var control = surface; control is not null && control != toolsPane; control = control.Parent)
            if (control == conversationPage) return conversationPage.Bounds;
        return Rectangle.Empty;
    }

    private void SizeReadingColumn(int width)
    {
        var compact = NarrowWindow;
        threadHeader.Height = Ui(compact ? 44 : 52);
        conversationView.SetCompact(compact);
        UpdateIdleFaceControls();
        var gutter = Ui(compact ? 10 : AmberTheme.ComposerGap);
        var rightInset = compact ? Ui(4) : 0;
        var extra = Math.Max(0, width - Ui(AmberTheme.ComposerWidth) - gutter * 2 - rightInset);
        readingColumn.Padding = new Padding(gutter + extra / 2, 0, gutter + rightInset + (extra + 1) / 2, 0);
        FitComposer?.Invoke();
        PlaceNavigationOverlay();
    }

    private int conversationCornerRadius;
    private Size conversationRegionExtent;

    private void RoundConversationCorner(Panel panel)
    {
        var size = panel.ClientSize;
        var radius = Ui(13);
        if (size.Width <= radius * 2 || size.Height <= radius * 2 ||
            (radius == conversationCornerRadius &&
                size.Width <= conversationRegionExtent.Width && size.Height <= conversationRegionExtent.Height)) return;

        // Só o canto superior esquerdo define a máscara. As bordas retas
        // continuam limitadas pelo HWND do painel enquanto a janela muda de tamanho.
        var desktop = SystemInformation.VirtualScreen.Size;
        var extent = new Size(Math.Max(size.Width, desktop.Width), Math.Max(size.Height, desktop.Height));
        using var outline = new GraphicsPath();
        outline.AddArc(0, 0, radius * 2, radius * 2, 180, 90);
        outline.AddLine(radius, 0, extent.Width, 0);
        outline.AddLine(extent.Width, 0, extent.Width, extent.Height);
        outline.AddLine(extent.Width, extent.Height, 0, extent.Height);
        outline.CloseFigure();
        var previous = panel.Region;
        panel.Region = new Region(outline);
        previous?.Dispose();
        conversationCornerRadius = radius;
        conversationRegionExtent = extent;
    }

    private void BuildFaceSlot()
    {
        var footer = new AmberContentPanel { Dock = DockStyle.Bottom, Height = Ui(73) };
        stateLabel.Dock = DockStyle.Top;
        stateLabel.Height = Ui(23);
        stateLabel.AutoSize = false;
        stateLabel.Font = Theme.Sans;
        stateLabel.TextAlign = ContentAlignment.MiddleCenter;
        stateLabel.BackColor = Color.Transparent;
        activityHint.Height = Ui(19);
        activityHint.BackColor = Color.Transparent;
        var show = Theme.Button(L("Detalhes da atividade", "Activity details"), () => ToggleTools(1));
        activityDetails = show;
        show.AccessibleName = L("Expandir etapas", "Expand activity");
        show.Dock = DockStyle.Bottom;
        show.AutoSize = false;
        show.MinimumSize = Size.Empty;
        show.Height = Ui(29);
        show.WithColors(foreground: () => Theme.Muted);
        show.Font = Theme.Small;
        footer.Controls.Add(activityHint);
        footer.Controls.Add(stateLabel);
        footer.Controls.Add(show);
        faceHost.Controls.Add(face);
        faceHost.Controls.Add(footer);
        faceHost.Resize += (_, _) =>
        {
            footer.Height = faceHost.ClientSize.Height < Ui(176) ? Ui(47) : Ui(73);
            show.Height = footer.Height < Ui(73) ? Ui(23) : Ui(29);
        };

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
        var idle = conversation.Count == 0 && job is null;
        if (activityDetails is { } details) details.Visible = !idle;
        if (faceGestures is { } gestures) gestures.Visible = !idle && threadHeader.Height > Ui(49);
    }

    private void BuildNavigation()
    {
        var selector = BuildModeSelector();
        var badge = brandBar = new AmberSurfacePanel
        {
            Dock = DockStyle.Top, Height = Ui(AmberTheme.BrandHeight), Padding = new Padding(Ui(6), 0, Ui(12), 0)
        };
        var search = Theme.IconButton(L("Pesquisar conversas", "Search conversations"), FluentIcon.Find, FocusChatSearch);
        search.Dock = DockStyle.Right;
        search.Width = Ui(26);
        search.MinimumSize = Size.Empty;
        badge.Controls.Add(selector);
        badge.Controls.Add(search);
        void FitSelector()
        {
            var inset = Ui(8);
            selector.Padding = new Padding(inset, 0, inset, 0);
            var height = Ui(39);
            var width = Math.Min(Ui(174), badge.ClientSize.Width - badge.Padding.Horizontal - search.Width - Ui(4));
            selector.Font = width < Ui(163) ? CompactModeSelectorFont : ModeSelectorFont;
            selector.SetBounds(badge.Padding.Left, Math.Max(0, (badge.Height - height) / 2), Math.Max(1, width), height);
        }
        badge.Resize += (_, _) => FitSelector();
        badge.DpiChangedAfterParent += (_, _) => FitSelector();
        FitSelector();

        BuildCompactRail();
        var create = RailButton(L("Novo chat", "New chat"), NewChat, icon: FluentIcon.Compose);
        var tasks = RailButton(L("Tarefas", "Tasks"), () => ToggleTools(1), icon: FluentIcon.Task);
        var searchBox = new RoundedSurface { Dock = DockStyle.Fill, Radius = Theme.ControlRadius, Fill = () => Theme.Panel };
        searchWrap.Padding = new Padding(Ui(11), 1, Ui(8), 1);
        searchWrap.Controls.Add(searchBox);
        var searchIcon = Theme.IconButton(L("Pesquisar conversas", "Search conversations"), FluentIcon.Find, () => searchChats.Focus());
        searchIcon.Dock = DockStyle.Left;
        searchIcon.Width = 33;
        searchBox.Padding = new Padding(0, 1, 8, 0);
        searchChats.BorderStyle = BorderStyle.None;
        searchChats.WithColors(() => Theme.Panel);
        searchChats.PlaceholderText = L("Pesquisar", "Search");
        searchChats.AccessibleName = searchChats.PlaceholderText;
        var searchField = new Panel { Dock = DockStyle.Fill, Padding = new Padding(0, 8, 0, 0) }.WithColors(() => Theme.Panel);
        searchChats.Dock = DockStyle.Top;
        searchChats.TextChanged += (_, _) => { chatListLimit = 8; Guard(RenderChats); chatViewport.ScrollTo(0); };
        searchChats.KeyDown += (_, e) =>
        {
            if (e.KeyCode != Keys.Escape || navigationOverlayOpen) return;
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
        var bottom = new AmberSurfacePanel
        {
            Dock = DockStyle.Bottom, Height = Ui(51), Padding = new Padding(Ui(5), 0, Ui(5), Ui(8))
        };
        account.Dock = DockStyle.Bottom;
        account.Height = Ui(40);
        account.AutoSize = false;
        bottom.Controls.Add(account);
        navRail.Controls.Add(bottom);
        navRail.Paint += (_, e) =>
        {
            using var divider = new Pen(Color.FromArgb(85, Theme.Edge));
            var x = navRail.ClientSize.Width - 1;
            e.Graphics.DrawLine(divider, x, Ui(9), x, navRail.ClientSize.Height - Ui(9));
        };

        sideDivider.MouseDown += (_, e) =>
        {
            if (e.Button == MouseButtons.Left && ClientSize.Width >= Ui(AmberTheme.WideBreakpoint)) sideDivider.Capture = true;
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
        var buttons = new AmberSurfacePanel { Dock = DockStyle.Top, Height = Ui(58) };
        var home = Theme.IconButton(L("Início", "Home"), FluentIcon.Home, GoHome);
        home.Tone = ButtonTone.Home;
        home.Selected = true;
        home.Margin = Padding.Empty;
        void FitHome()
        {
            var size = Math.Min(Ui(AmberTheme.HomeSize), Math.Max(Ui(36), buttons.Width - Ui(10)));
            home.Bounds = new Rectangle((buttons.Width - size) / 2, Ui(11), size, size);
        }
        buttons.Resize += (_, _) => FitHome();
        FitHome();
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
        var row = new AmberSurfacePanel
        {
            Dock = DockStyle.Top, Height = Ui(AmberTheme.RowHeight), Padding = new Padding(Ui(12), 1, Ui(8), 1)
        };
        button.Dock = DockStyle.Fill;
        row.Controls.Add(button);
        return row;
    }

    private void BuildComposer()
    {
        var box = new RoundedSurface
        {
            Dock = DockStyle.Fill, Stroke = true, StrokeColor = () => Theme.ComposerStroke,
            Fill = () => Theme.ComposerFill, Radius = AmberTheme.ComposerRadius, ComposerFinish = true
        };
        composer.Controls.Add(box);
        composer.Resize += (_, _) => PlaceNavigationOverlay();
        taskInput.Dock = DockStyle.Fill;
        taskInput.Multiline = true;
        taskInput.MaxLength = 6000;
        taskInput.ScrollBars = RichTextBoxScrollBars.Vertical;
        taskInput.BorderStyle = BorderStyle.None;
        taskInput.WithColors(() => Theme.ComposerFill);
        taskInput.Font = Theme.Input;
        taskInput.AccessibleName = L("Envie uma mensagem ao NIX", "Message NIX");
        var placeholder = Theme.Label(L("O que vamos criar hoje?", "What are we creating today?"), true);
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
        taskInput.TextChanged += (_, _) =>
        {
            placeholder.Visible = taskInput.TextLength == 0;
            if (job is null) face.Interact();
        };
        var field = new Panel { Dock = DockStyle.Top, Height = Ui(AmberTheme.ComposerInputHeight) }
            .WithColors(() => Theme.ComposerFill);
        field.Controls.Add(taskInput);
        field.Controls.Add(placeholder);
        placeholder.BringToFront();
        var attach = Theme.IconButton(L("Anexar arquivo", "Attach file"), FluentIcon.Attach, () => Guard(AttachFile));
        idleControls.AddRange([attach, modelPicker, sessionPicker]);
        var actions = Theme.Row(attach, sessionPicker);
        actions.Dock = DockStyle.Left;
        actions.Padding = Padding.Empty;
        sessionPicker.Text = L("Sessão", "Session");
        sessionPicker.AutoSize = false;
        sessionPicker.Width = Ui(135);
        var sessionMenu = Theme.Menu(compactRows: true);
        sessionMenu.Closed += (_, e) => RestoreComposerFocus(sessionPicker, e);
        sessionPicker.Click += (_, _) =>
        {
            ClearMenu(sessionMenu.Items);
            var modes = new ComposerSubmenu(this, L("Modo", "Mode"), FluentIcon.Task);
            if (modes.DropDown is ToolStripDropDownMenu modeMenu) modeMenu.ShowCheckMargin = true;
            AddModeOptions(modes.DropDownItems);
            sessionMenu.Items.Add(modes);
            AddChoice(sessionMenu, permission, L("Permissões", "Permissions"), FluentIcon.Shield);
            sessionMenu.Items.Add(new ToolStripSeparator());
            var research = new ToolStripMenuItem(L("Pesquisar na Wikipédia", "Search Wikipedia"), null, (_, _) => _ = SearchFromComposerAsync());
            Theme.SetMenuIcon(research, FluentIcon.Find);
            sessionMenu.Items.Add(research);
            sessionMenu.Items.Add(ProfileCommand(L("Selecionar workspace", "Choose workspace"), FluentIcon.Folder, PickWorkspace));
            sessionMenu.Items.Add(new ToolStripSeparator());
            var pin = ProfileCommand(pinChat.Text, FluentIcon.Pin, TogglePin);
            pin.Enabled = pinChat.Enabled;
            sessionMenu.Items.Add(pin);
            var resume = new ToolStripMenuItem(resumeTask.Text, null, (_, _) => _ = StartAsync(true)) { Enabled = resumeTask.Enabled };
            Theme.SetMenuIcon(resume, FluentIcon.Forward);
            sessionMenu.Items.Add(resume);
            ShowComposerMenu(sessionMenu, sessionPicker, AmberTheme.MenuWidth);
        };
        modelPicker.AutoSize = false;
        modelPicker.Width = 134;
        var menu = Theme.Menu(compactRows: true);
        menu.Closed += (_, e) => RestoreComposerFocus(modelPicker, e);
        modelPicker.Click += (_, _) =>
        {
            ClearMenu(menu.Items);
            foreach (var (label, detail, top, bottom) in new[]
            {
                ("Cookie", L("Rápido e leve", "Fast and light"), "#F5D9B4", "#CBA275"),
                ("Coffee", L("Equilibrado", "Balanced"), "#DFBB96", "#A9754B"),
                ("Mocha", L("Avançado", "Advanced"), "#EAC19F", "#B47D55"),
                ("Espresso", L("Maior capacidade disponível", "Highest available capacity"), "#FFF0C2", "#E8AB43")
            })
                menu.Items.Add(new IntelligencePreview(label, detail, ColorTranslator.FromHtml(top), ColorTranslator.FromHtml(bottom))
                {
                    Enabled = false, AccessibleDescription = detail, AccessibleName = label + " · " + detail
                });
            menu.Items.Add(new ToolStripSeparator());
            var actual = new ComposerSubmenu(this, L("Perfil em uso", "Active profile"));
            for (var i = 0; i < profiles.Items.Count; i++)
            {
                var index = i;
                var name = ModelAt(index);
                var caption = profiles.Items[i] + " · " + (name.Length == 0 ? L("Modelo não configurado", "Model not configured") : name);
                var item = new ToolStripMenuItem(caption) { Checked = index == options.Profile };
                item.Click += (_, _) => profiles.SelectedIndex = index;
                actual.DropDownItems.Add(item);
            }
            menu.Items.Add(actual);
            menu.Items.Add(L("Configurar modelos", "Configure models"), null, (_, _) => Guard(() => EditSettings(SettingsSection.Models)));
            ShowComposerMenu(menu, modelPicker, 280);
        };
        FormClosed += (_, _) => { sessionMenu.Dispose(); menu.Dispose(); };
        pinChat.Text = L("Fixar conversa", "Pin conversation");
        resumeTask.Text = L("Retomar tarefa", "Resume task");
        sendButton = Theme.IconButton(L("Enviar mensagem", "Send message"), FluentIcon.SendUp,
            () => _ = StartAsync(), true);
        idleControls.Add(sendButton);
        stop.Tone = ButtonTone.Quiet;
        var buttons = Theme.Row(modelPicker, stop, sendButton);
        buttons.Dock = DockStyle.Right;
        buttons.Padding = Padding.Empty;
        var toolbar = new Panel { Dock = DockStyle.Bottom, BackColor = Color.Transparent };
        toolbar.Controls.Add(actions);
        toolbar.Controls.Add(buttons);
        box.Controls.Add(field);
        box.Controls.Add(toolbar);
        (bool Compact, bool Tight, int Dpi)? toolbarMetrics = null;
        void FitToolbar()
        {
            var compact = NarrowWindow;
            var tight = composer.ClientSize.Width < Ui(338);
            var metrics = (compact, tight, DeviceDpi);
            if (metrics == toolbarMetrics) return;
            toolbarMetrics = metrics;
            var sidePadding = Ui(compact ? 12 : 17);
            box.Padding = new Padding(sidePadding, Ui(compact ? 10 : 14), sidePadding, Ui(compact ? 10 : 13));
            composer.Padding = new Padding(0, Ui(compact ? 8 : 0), 0,
                Ui(compact ? AmberTheme.CompactComposerFooter : AmberTheme.ComposerFooter));
            composer.Height = Ui(compact ? AmberTheme.CompactComposerHeight : AmberTheme.ComposerHeight) + composer.Padding.Vertical;
            var keySize = Ui(AmberTheme.ComposerActionSize);
            field.Height = Ui(AmberTheme.ComposerInputHeight);
            toolbar.Height = keySize + Ui(2);
            sendButton.Size = stop.Size = new Size(keySize, keySize);
            sendButton.MinimumSize = stop.MinimumSize = Size.Empty;
            sendButton.Margin = new Padding(0, 1, 0, 1);
            stop.Margin = new Padding(0, 1, Ui(4), 1);
            attach.Size = new Size(keySize, keySize);
            attach.MinimumSize = Size.Empty;
            attach.Margin = stop.Margin;
            sessionPicker.MinimumSize = Size.Empty;
            sessionPicker.Size = new Size(Ui(tight ? 34 : compact ? 90 : 100), keySize);
            sessionPicker.Text = tight ? "" : L("Sessão", "Session");
            sessionPicker.AccessibleName = L("Sessão e permissões", "Session and permissions");
            sessionPicker.Padding = new Padding(Ui(tight ? 0 : 4), 0, Ui(2), 0);
            sessionPicker.Margin = new Padding(0, 1, 0, 1);
            modelPicker.MinimumSize = Size.Empty;
            modelPicker.Size = new Size(Ui(tight ? 84 : compact ? 112 : 134), keySize);
            modelPicker.Padding = new Padding(Ui(3), 0, Ui(3), 0);
            modelPicker.Margin = stop.Margin;
            modelPicker.TrailingGlyph = tight ? FluentIcon.None : FluentIcon.Down;
        }
        FitComposer = FitToolbar;
        composer.ClientSizeChanged += (_, _) => FitToolbar();
        FitToolbar();
    }

    private void PasteComposerText() => taskInput.Paste(DataFormats.GetFormat(DataFormats.UnicodeText));

    private void AddChoice(ContextMenuStrip menu, ComboBox options, string label, FluentIcon glyph)
    {
        var group = new ComposerSubmenu(this, label, glyph);
        for (var i = 0; i < options.Items.Count; i++)
        {
            var index = i;
            var item = new ToolStripMenuItem(options.Items[i]?.ToString() ?? "") { Checked = i == options.SelectedIndex };
            item.Click += (_, _) => options.SelectedIndex = index;
            group.DropDownItems.Add(item);
        }
        menu.Items.Add(group);
    }

    private bool layingOutInternalView;

    private void ApplyInternalLayout(Action update)
    {
        Control[] regions = [this, sideArea, navigation, conversationPage, readingColumn];
        var window = !layingOutInternalView && IsHandleCreated && Visible && WindowState != FormWindowState.Minimized
            ? Handle : IntPtr.Zero;
        const int setRedraw = 0x000B; // WM_SETREDRAW
        if (window != IntPtr.Zero)
        {
            layingOutInternalView = true;
            SendMessage(window, setRedraw, 0, 0);
        }
        try
        {
            foreach (var region in regions) region.SuspendLayout();
            try { update(); }
            finally { ResumeNativePanes(regions); }
        }
        finally
        {
            if (window != IntPtr.Zero)
            {
                layingOutInternalView = false;
                if (IsHandleCreated && Handle == window)
                {
                    SendMessage(window, setRedraw, 1, 0);
                    const uint repaint = 0x05A1; // RDW_INVALIDATE | RDW_NOERASE | RDW_ALLCHILDREN | RDW_UPDATENOW | RDW_FRAME
                    RedrawWindow(window, IntPtr.Zero, IntPtr.Zero, repaint);
                }
            }
        }
    }

    private void ApplyPaneWidths()
    {
        var compact = NarrowWindow;
        var wide = ClientSize.Width >= Ui(AmberTheme.WideBreakpoint);
        navRail.Width = Ui(wide ? AmberTheme.RailWidth : AmberTheme.CompactRailWidth);
        sideDivider.Width = Ui(4);
        sideDivider.Cursor = wide ? Cursors.VSplit : Cursors.Default;
        if (brandBar is { } badge) badge.Height = Ui(wide ? AmberTheme.BrandHeight : 63);
        if (compact != wasCompact)
        {
            railTimer.Stop();
            var restoreOverlayFocus = navigationOverlayOpen && navigation.ContainsFocus;
            CloseNavigationOverlay(false);
            wasCompact = compact;
            if (restoreOverlayFocus) navigationToggle?.Focus();
        }
        var stackTools = compact && (ClientSize.Height >= Ui(465) || ClientSize.Width < Ui(565));
        var movingTools = stackTools != toolsStacked;
        if (movingTools)
        {
            toolsStacked = stackTools;
            toolsPane.Hide();
            toolsPane.Dock = stackTools ? DockStyle.Top : DockStyle.Right;
        }
        if (stackTools) toolsPane.Height = Math.Clamp((ClientSize.Height - TitleHeight) / 3, Ui(82), Ui(220));
        else toolsPane.Width = Math.Min(Math.Clamp(ClientSize.Width / 3, Ui(210), Ui(445)),
            Math.Max(Ui(160), ClientSize.Width - navRail.Width - Ui(335)));
        if (movingTools)
        {
            toolsPane.Parent = stackTools ? readingColumn : this;
            if (stackTools) toolsPane.SendToBack();
            else Controls.SetChildIndex(toolsPane, Controls.GetChildIndex(conversationPage) + 1);
            toolsPane.Visible = settingsView is null && options.ShowTools;
        }
        settingsView?.SetCompact(compact);
        if (compact)
        {
            sideArea.Width = navRail.Width;
            sideDivider.Hide();
            if (!navigationOverlayOpen) navigation.Hide();
            sideArea.Visible = !fullScreen || settingsView is not null;
            PlaceNavigationOverlay();
            return;
        }
        if (railTimer.Enabled) return;
        if (fullScreen && settingsView is null) { sideArea.Hide(); return; }
        sideArea.Show();
        var expand = settingsView is null ? options.ShowSidebar && CanExpandSidebar() : !collapseSettingsNavigation;
        navigation.Visible = expand;
        sideDivider.Visible = expand;
        sideArea.Width = navRail.Width + (expand ? SidebarWidth + sideDivider.Width : 0);
    }

    private int SidebarWidth => NarrowWindow
        ? Ui(AmberTheme.OverlaySidebarWidth)
        : ClientSize.Width < Ui(AmberTheme.WideBreakpoint)
            ? Ui(AmberTheme.IntermediateSidebarWidth)
            : Ui(Math.Clamp(options.SidebarWidth, 250, 300));

    private bool CanExpandSidebar() => !toolsPane.Visible ||
        ClientSize.Width >= navRail.Width + SidebarWidth + toolsPane.Width + Ui(350);

    private void ToggleNavigation(Control? anchor = null)
    {
        if (NarrowWindow)
        {
            if (navigationOverlayOpen) CloseNavigationOverlay(true, anchor);
            else OpenNavigationOverlay(anchor ?? navigationToggle);
            return;
        }
        if (settingsView is not null)
        {
            collapseSettingsNavigation = !collapseSettingsNavigation;
            ApplyInternalLayout(ApplyPaneWidths);
            return;
        }
        if (!CanExpandSidebar())
        {
            ApplyInternalLayout(() =>
            {
                options.ShowTools = false;
                options.ShowSidebar = true;
                toolsPane.Hide();
            });
        }
        else options.ShowSidebar = !options.ShowSidebar;
        options.Save();
        if (!Theme.Animate) { ApplyInternalLayout(ApplyPaneWidths); return; }
        railFrom = Math.Max(0, sideArea.Width - navRail.Width);
        railTo = options.ShowSidebar ? SidebarWidth + sideDivider.Width : 0;
        navigation.Visible = sideDivider.Visible = true;
        railStart = Environment.TickCount64;
        railTimer.Start();
    }

    private void OpenNavigationOverlay(Control? anchor)
    {
        if (navigationOverlayOpen || !NarrowWindow) return;
        overlayAnchor = anchor;
        navigationOverlayOpen = true;
        navigation.Hide();
        navigation.Parent = this;
        navigation.Dock = DockStyle.None;
        navigation.IsGlass = true;
        PlaceNavigationOverlay();
        navigation.Show();
        navigation.BringToFront();
        if (settingsView is { } settings)
        {
            foreach (var item in Descendants(settings).Where(item => item.TabStop))
            {
                settingsTabStops.Add(item);
                item.TabStop = false;
            }
            settings.FocusSearch();
        }
        else ShowChatSearch();
        UpdateOverlayAccessibility();
    }

    private void PlaceNavigationOverlay()
    {
        if (!navigationOverlayOpen || !IsHandleCreated) return;
        var top = fullScreen ? 0 : TitleHeight;
        var bottom = settingsView is null
            ? PointToClient(composer.PointToScreen(Point.Empty)).Y - Ui(1)
            : ClientSize.Height - Ui(8);
        var bounds = new Rectangle(navRail.Width, top, Math.Min(SidebarWidth, ClientSize.Width - navRail.Width - Ui(8)),
            Math.Max(Ui(1), bottom - top));
        if (navigation.Bounds == bounds && navigation.Region is not null) return;
        navigation.Bounds = bounds;
        using var shape = AmberTheme.Rounded(navigation.ClientRectangle, Ui(AmberTheme.FlyoutRadius));
        var previous = navigation.Region;
        navigation.Region = new Region(shape);
        previous?.Dispose();
    }

    private void CloseNavigationOverlay(bool restoreFocus, Control? anchor = null)
    {
        if (!navigationOverlayOpen) return;
        navigationOverlayOpen = false;
        navigation.Hide();
        var previous = navigation.Region;
        navigation.Region = null;
        previous?.Dispose();
        navigation.Parent = sideArea;
        sideArea.Controls.SetChildIndex(navigation, 0);
        navigation.Dock = DockStyle.Fill;
        navigation.IsGlass = false;
        foreach (var item in settingsTabStops)
            if (!item.IsDisposed) item.TabStop = true;
        settingsTabStops.Clear();
        if (restoreFocus) (anchor ?? overlayAnchor ?? navigationToggle)?.Focus();
        overlayAnchor = null;
        UpdateOverlayAccessibility();
    }

    private void UpdateOverlayAccessibility()
    {
        if (navigationToggle is null) return;
        navigationToggle.AccessibleDescription = navigationOverlayOpen
            ? L("Painel aberto", "Panel expanded") : L("Painel fechado", "Panel collapsed");
    }

    private static IEnumerable<Control> Descendants(Control root)
    {
        foreach (Control child in root.Controls)
        {
            yield return child;
            foreach (var item in Descendants(child)) yield return item;
        }
    }

    bool IMessageFilter.PreFilterMessage(ref System.Windows.Forms.Message message)
    {
        var pointer = message.Msg is 0x0201 or 0x0204 or 0x0207 or 0x020A;
        if (!pointer && message.Msg != 0x0100) return false;
        if (Control.FromChildHandle(message.HWnd) is not { } target || target.FindForm() != this) return false;
        if (job is null) face.Interact();
        if (!navigationOverlayOpen || !pointer || message.Msg == 0x020A) return false;
        if (navigation.Contains(target) || target == navigation || target == navigationToggle) return false;
        var actionable = target.CanSelect && target.TabStop && target is not ScrollViewport;
        CloseNavigationOverlay(!actionable);
        return false;
    }

    private void AnimateRail()
    {
        var p = Math.Clamp((Environment.TickCount64 - railStart) / (double)AmberTheme.PanelMilliseconds, 0, 1);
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
        SetToolsVisible(show, show ? tab : null);
    }

    private void SetToolsVisible(bool value, int? selected = null)
    {
        ApplyInternalLayout(() =>
        {
            if (selected is int page) tabs.SelectedIndex = page;
            options.ShowTools = value;
            toolsPane.Visible = value;
            ApplyPaneWidths();
        });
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
            if (NarrowWindow) { OpenNavigationOverlay(navigationToggle); settings.FocusSearch(); return; }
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
        if (navigationOverlayOpen) CloseNavigationOverlay(false);
        if (!NarrowWindow && !fullScreen && !options.ShowSidebar) ToggleNavigation();
        taskInput.Focus();
    }

    protected override bool ProcessCmdKey(ref System.Windows.Forms.Message msg, Keys keyData)
    {
        if (keyData == Keys.Down && ActiveControl is FluentButton focused && (focused == sessionPicker || focused == modelPicker || focused == account || focused == modeSelector))
        {
            focused.PerformClick();
            return true;
        }
        if (keyData == Keys.Escape && navigationOverlayOpen) { CloseNavigationOverlay(true); return true; }
        if (keyData == (Keys.Control | Keys.Oemcomma)) { Guard(EditSettings); return true; }
        if (settingsView is { } settings)
        {
            if (keyData == Keys.Escape) { settings.RequestClose(); return true; }
            if (keyData is (Keys.Control | Keys.N) or (Keys.Control | Keys.L)
                or (Keys.Alt | Keys.Left) or (Keys.Alt | Keys.Right)) return true;
        }
        if (keyData == (Keys.Control | Keys.L)) { taskInput.Focus(); return true; }
        if (keyData == (Keys.Control | Keys.K)) { FocusChatSearch(); return true; }
        if (keyData == (Keys.Control | Keys.O) && job is null && settingsView is null) { Guard(PickWorkspace); return true; }
        if (keyData == (Keys.Control | Keys.N) && job is null) { Guard(NewChat); return true; }
        if (keyData == (Keys.Alt | Keys.Left)) { Guard(() => NavigateChat(backChats, forwardChats)); return true; }
        if (keyData == (Keys.Alt | Keys.Right)) { Guard(() => NavigateChat(forwardChats, backChats)); return true; }
        if (keyData == Keys.F11) { ToggleFullScreen(); return true; }
        return base.ProcessCmdKey(ref msg, keyData);
    }
}
