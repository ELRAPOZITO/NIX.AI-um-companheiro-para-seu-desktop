using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

namespace NixCode;

internal sealed partial class MainWindow
{
    private readonly Panel titleCommands = new() { BackColor = Theme.TitleSurface };
    private const int TitleControlHeight = 28;
    private const int TitleCornerRadius = 6;
    private static readonly Font TitleMenuFont = new(Theme.Sans.FontFamily, 9.75f);
    private readonly TitleMenuStrip titleMenu = new() { Dock = DockStyle.Fill, GripStyle = ToolStripGripStyle.Hidden };
    private FlowLayoutPanel? titleNavigation;
    private TextBoxBase? titleEditTarget;
    private readonly bool usesCustomFrame = OperatingSystem.IsWindowsVersionAtLeast(10, 0, 17763);
    private Size? liveResizeStart;
    private bool nativeLayoutSuspended;
    private bool applyingNativeWindowState;
    private FormWindowState nativeWindowState;
    private bool nativeRedrawPending;
    private bool composingMaximize;
    internal bool InLiveResize => liveResizeStart.HasValue;
    internal AmberTheme.GradientCache Gradients { get; } = new();
    private bool fullScreen;
    private bool changingFullScreen;
    private FormWindowState screenRestoreState;
    private Rectangle screenRestoreBounds;
    private int captionHover;
    private int captionPressed;
    private CaptionButton[] captionButtons = [];
    private int TitleHeight => Ui(AmberTheme.TitleHeight);
    private int RestoredTopInset => Math.Max(1, Ui(1));
    private int appliedTitleHeight;
    private int titleMenuWidth;
    private (bool Narrow, int Dpi)? titleMenuMetrics;
    private bool appliedHighContrast = Theme.HighContrast;
    private readonly System.Runtime.CompilerServices.ConditionalWeakTable<Control, Color[]> normalControlColors = new();
    private int CaptionSlot => Ui(ClientSize.Width < Ui(AmberTheme.WideBreakpoint) ? 34 : 46);
    private FluentButton? navigationToggle;

    private void BuildTitleMenu()
    {
        var toggle = navigationToggle = Theme.IconButton(L("Alternar barra lateral", "Toggle sidebar"),
            FluentIcon.Pane, () => ToggleNavigation(navigationToggle));
        goBack = Theme.IconButton(L("Voltar", "Back"), FluentIcon.Back, () => Guard(() => NavigateChat(backChats, forwardChats)));
        goForward = Theme.IconButton(L("Avançar", "Forward"), FluentIcon.Forward, () => Guard(() => NavigateChat(forwardChats, backChats)));
        titleNavigation = Theme.Row(toggle, goBack, goForward);
        titleNavigation.Dock = DockStyle.Left;
        titleNavigation.AutoSize = false;

        foreach (var button in new[] { toggle, goBack, goForward })
        {
            button.MinimumSize = Size.Empty;
            button.PaintBackdrop = AmberTheme.PaintChrome;
            button.IconSize = 17;
            button.InteractionRadius = TitleCornerRadius;

        }
        titleMenu.BackColor = Theme.TitleSurface;
        titleMenu.ForeColor = Theme.Pick(AmberTheme.TitleInk, SystemColors.MenuText);
        titleMenu.Font = TitleMenuFont;
        titleMenu.Renderer = new TitleMenuRenderer(this);
        titleCommands.Paint += PaintTitleSurface;
        titleNavigation.Paint += PaintTitleSurface;
        foreach (Control control in new Control[] { titleCommands, titleNavigation, titleMenu, toggle, goBack, goForward })
            _ = new TitleResizePassThrough(this, control);
        MainMenuStrip = titleMenu;
        titleMenu.MenuActivate += (_, _) => RememberEditTarget();
        titleMenu.MouseDown += (_, _) => RememberEditTarget();
        titleMenu.Items.AddRange([
            BuildFileMenu(), BuildEditMenu(), BuildViewMenu(), BuildHelpMenu()
        ]);
        titleMenu.TrackHover();
        titleCommands.Controls.Add(titleMenu);
        titleCommands.Controls.Add(titleNavigation);
        Controls.Add(titleCommands);
        if (usesCustomFrame)
        {
            captionButtons =
            [
                new(this, 8, L("Minimizar", "Minimize")),
                new(this, 9, L("Maximizar", "Maximize")),
                new(this, 20, L("Fechar", "Close"))
            ];
            Controls.AddRange(captionButtons);
        }
        Resize += (_, _) =>
        {
            if (applyingNativeWindowState || changingFullScreen || WindowState == FormWindowState.Minimized) return;
            ResizeTitleForClient();
        };
        UpdateChatNavigation();
        ResizeTitleMenu();
    }

    private static void PaintTitleSurface(object? sender, PaintEventArgs e)
    {
        if (sender is Control surface) AmberTheme.PaintChrome(surface, e.Graphics, e.ClipRectangle);
    }

    private void RememberEditTarget()
    {
        var focus = GetFocus();
        for (var control = Control.FromChildHandle(focus); control is not null; control = control.Parent)
            if (control is TextBoxBase field && !field.IsDisposed)
            {
                titleEditTarget = field;
                return;
            }
        if (Control.FromChildHandle(focus) is { } focused && focused.FindForm() == this && focused != titleMenu)
            titleEditTarget = null;
    }

    private ToolStripMenuItem BuildFileMenu()
    {
        var menu = new ToolStripMenuItem(L("&Arquivo", "&File"));
        var create = Command(L("Novo chat", "New chat"), NewChat, "Ctrl+N", FluentIcon.Compose);
        var projects = new ToolStripMenuItem(L("Abrir projeto", "Open project"));
        Theme.SetMenuIcon(projects, FluentIcon.Folder);
        var open = Command(L("Abrir pasta…", "Open folder…"), PickWorkspace, "Ctrl+O", FluentIcon.Folder);
        var close = Command(L("Fechar workspace", "Close workspace"), () => OpenChat(Draft(null, true)), icon: FluentIcon.Stop);
        var exit = Command(L("Sair", "Exit"), Close, "Alt+F4", FluentIcon.Exit);
        menu.DropDownItems.AddRange([create, projects, open, new ToolStripSeparator(), close, exit]);
        StyleTitlePopup(projects);
        menu.DropDownOpening += (_, _) =>
        {
            create.Enabled = open.Enabled = job is null && settingsView is null;
            close.Enabled = create.Enabled && workspace is not null;
            ClearMenu(projects.DropDownItems);
            var known = new[] { workspace?.Root }.Concat(chatCatalog.Read().Where(item => !item.Archived)
                .Select(item => item.Workspace)).OfType<string>().Where(Directory.Exists)
                .Distinct(StringComparer.OrdinalIgnoreCase).Order().ToArray();
            foreach (var path in known)
                projects.DropDownItems.Add(Command(ProjectLabel(path), () => OpenProject(path), icon: FluentIcon.Folder));
            projects.Enabled = create.Enabled && known.Length > 0;
        };
        StyleTitlePopup(menu);
        return menu;
    }

    private ToolStripMenuItem BuildEditMenu()
    {
        var menu = new ToolStripMenuItem(L("&Editar", "&Edit"));
        TextBoxBase? Target() => titleEditTarget is { IsDisposed: false, Visible: true } field ? field : null;
        bool Shareable() => Target() is not TextBox { UseSystemPasswordChar: true };
        var undo = Command(L("Desfazer", "Undo"), () => Target()?.Undo(), "Ctrl+Z", FluentIcon.Undo);
        var redo = Command(L("Refazer", "Redo"), () =>
        {
            if (Target() is RichTextBox rich) rich.Redo();
        }, "Ctrl+Y", FluentIcon.Forward);
        var cut = Command(L("Recortar", "Cut"), () => { if (Shareable()) Target()?.Cut(); }, "Ctrl+X", FluentIcon.Cut);
        var copy = Command(L("Copiar", "Copy"), () => { if (Shareable()) Target()?.Copy(); }, "Ctrl+C", FluentIcon.Copy);
        var paste = Command(L("Colar", "Paste"), () =>
        {
            if (Target() == taskInput) PasteComposerText();
            else Target()?.Paste();
        }, "Ctrl+V", FluentIcon.Paste);
        var all = Command(L("Selecionar tudo", "Select all"), () => Target()?.SelectAll(), "Ctrl+A", FluentIcon.SelectAll);
        menu.DropDownItems.AddRange([undo, redo, new ToolStripSeparator(), cut, copy, paste, new ToolStripSeparator(), all]);
        menu.DropDownOpening += (_, _) =>
        {
            RememberEditTarget();
            var field = Target();
            var editable = field is { ReadOnly: false, Enabled: true };
            undo.Enabled = editable && field!.CanUndo;
            redo.Enabled = editable && field is RichTextBox { CanRedo: true };
            cut.Enabled = Shareable() && editable && field!.SelectionLength > 0;
            copy.Enabled = Shareable() && field is { SelectionLength: > 0 };
            try { paste.Enabled = editable && Clipboard.ContainsText(); }
            catch (ExternalException) { paste.Enabled = false; }
            all.Enabled = field is { TextLength: > 0 };
        };
        StyleTitlePopup(menu);
        return menu;
    }

    private ToolStripMenuItem BuildViewMenu()
    {
        var menu = new ToolStripMenuItem(L("E&xibir", "&View"));
        var sidebar = Command(L("Barra lateral", "Sidebar"), () => ToggleNavigation(), icon: FluentIcon.Pane);
        var files = Command(L("Arquivos", "Files"), () => ToggleTools(0), icon: FluentIcon.Folder);
        var activityItem = Command(L("Atividades", "Activity"), () => ToggleTools(1), icon: FluentIcon.Task);
        var terminalItem = Command("Terminal", () => ToggleTools(3), icon: FluentIcon.Terminal);
        var archived = Command(L("Conversas arquivadas", "Archived chats"), ToggleArchivedChats, icon: FluentIcon.History);
        var screen = Command(L("Tela inteira", "Full screen"), ToggleFullScreen, "F11", FluentIcon.CaptionMaximize);
        var appearance = Command(L("Configurações de aparência", "Appearance settings"), () => EditSettings(SettingsSection.Appearance), icon: FluentIcon.Settings);
        menu.DropDownItems.AddRange([sidebar, terminalItem, files, activityItem, archived, new ToolStripSeparator(), screen, appearance]);
        menu.DropDownOpening += (_, _) =>
        {
            sidebar.Text = navigation.Visible ? L("Ocultar barra lateral", "Hide sidebar") : L("Mostrar barra lateral", "Show sidebar");
            files.Text = toolsPane.Visible && tabs.SelectedIndex == 0 ? L("Ocultar arquivos", "Hide files") : L("Mostrar arquivos", "Show files");
            activityItem.Text = toolsPane.Visible && tabs.SelectedIndex == 1 ? L("Ocultar atividades", "Hide activity") : L("Mostrar atividades", "Show activity");
            terminalItem.Text = toolsPane.Visible && tabs.SelectedIndex == 3 ? L("Ocultar terminal", "Hide terminal") : L("Mostrar terminal", "Show terminal");
            screen.Text = fullScreen ? L("Sair da tela inteira", "Exit full screen") : L("Tela inteira", "Full screen");
            appearance.Enabled = job is null;
            archived.Enabled = job is null && settingsView is null;
            archived.Checked = showArchived;
            terminalItem.Enabled = files.Enabled = activityItem.Enabled = settingsView is null;
        };
        StyleTitlePopup(menu);
        return menu;
    }

    private ToolStripMenuItem BuildHelpMenu()
    {
        var menu = new ToolStripMenuItem(L("A&juda", "&Help"));
        var update = Command(L("Verificar atualizações", "Check for updates"), () => EditSettings(SettingsSection.Diagnostics, checkUpdate: true), icon: FluentIcon.Refresh);
        var about = Command(L("Sobre o NIX Amber", "About NIX Amber"), () => EditSettings(SettingsSection.Profile), icon: FluentIcon.Info);
        menu.DropDownItems.AddRange([
            Command(L("Documentação", "Documentation"), () => OpenLink(new Uri(Settings.OfficialRepo + "#readme")), icon: FluentIcon.File),
            Command(L("Repositório oficial", "Official repository"), () => OpenLink(new Uri(Settings.OfficialRepo)), icon: FluentIcon.Globe),
            Command(L("Relatar problema", "Report a problem"), () => OpenLink(new Uri(Settings.OfficialRepo + "/issues/new")), icon: FluentIcon.Task),
            new ToolStripSeparator(), update, about
        ]);
        menu.DropDownOpening += (_, _) => update.Enabled = about.Enabled = job is null;
        StyleTitlePopup(menu);
        return menu;
    }

    private static void StyleTitlePopup(ToolStripMenuItem item)
    {
        // Um popup explícito mantém o renderizador de Glass ao entrar no MenuStrip do título.
        var children = item.DropDownItems.Cast<ToolStripItem>().ToArray();
        var popup = new ToolStripDropDownMenu { ShowImageMargin = true };
        var previous = item.DropDown;
        popup.Items.AddRange(children);
        item.DropDown = popup;
        previous.Dispose();
        Theme.StyleSubmenu(item);
        popup.Opening += (_, _) =>
        {
            var minimum = popup.LogicalToDeviceUnits(AmberTheme.MenuWidth);
            popup.MinimumSize = Size.Empty;
            var extra = Math.Max(0, minimum - popup.GetPreferredSize(Size.Empty).Width);
            foreach (var command in popup.Items.OfType<ToolStripMenuItem>())
            {
                var padding = command.Padding;
                padding.Right += extra;
                command.Padding = padding;
            }
            popup.MinimumSize = new Size(minimum, 0);
        };
    }

    private ToolStripMenuItem Command(string title, Action action, string shortcut = "", FluentIcon icon = FluentIcon.None)
    {
        var item = new ToolStripMenuItem(title) { ShortcutKeyDisplayString = shortcut, ForeColor = Theme.Ink };
        if (icon != FluentIcon.None) Theme.SetMenuIcon(item, icon);
        item.Click += (_, _) => Guard(action);
        return item;
    }

    private static void ClearMenu(ToolStripItemCollection items)
    {
        while (items.Count > 0) items[0].Dispose();
    }

    private void ResizeTitleForClient()
    {
        if (!fullScreen && IsHandleCreated && appliedTitleHeight != TitleHeight) RefreshWindowMaterial();
        else ResizeTitleMenu();
    }

    private void ResizeTitleMenu()
    {
        if (titleNavigation is null) return;
        Padding = new Padding(0, fullScreen ? 0 : TitleHeight, 0, 0);
        titleCommands.Visible = !fullScreen;
        foreach (var button in captionButtons) button.Visible = !fullScreen;
        if (fullScreen) return;
        var metrics = (Narrow: NarrowWindow, Dpi: DeviceDpi);
        if (metrics != titleMenuMetrics)
        {
            var itemHeight = Ui(TitleControlHeight);
            var top = (TitleHeight - itemHeight) / 2;
            titleNavigation.Padding = new Padding(Ui(metrics.Narrow ? 4 : 8), top, Ui(3), 0);
            var navigationWidth = titleNavigation.Padding.Horizontal;
            foreach (Control button in titleNavigation.Controls)
            {
                button.Size = new Size(Ui(metrics.Narrow ? 26 : 30), itemHeight);
                button.Margin = new Padding(Ui(1), 0, Ui(1), 0);
                navigationWidth += button.Width + button.Margin.Horizontal;
            }
            titleNavigation.Width = navigationWidth;

            titleMenu.Padding = new Padding(0, top, 0, TitleHeight - itemHeight - top);
            titleMenuWidth = navigationWidth;
            using var menuGraphics = titleMenu.IsHandleCreated ? titleMenu.CreateGraphics() : null;
            const TextFormatFlags measurement = TextFormatFlags.NoPadding | TextFormatFlags.SingleLine;
            foreach (ToolStripItem item in titleMenu.Items)
            {
                var textSize = menuGraphics is null
                    ? TextRenderer.MeasureText(item.Text, titleMenu.Font, Size.Empty, measurement)
                    : TextRenderer.MeasureText(menuGraphics, item.Text, titleMenu.Font, Size.Empty, measurement);
                item.AutoSize = false;
                item.Size = new Size(textSize.Width + Ui(metrics.Narrow ? 12 : 18), itemHeight);
                item.Margin = new Padding(Ui(1), 0, Ui(1), 0);
                titleMenuWidth += item.Width + item.Margin.Horizontal;
            }
            titleMenuMetrics = metrics;
        }
        var reserve = captionButtons.Length * CaptionSlot;
        titleCommands.SetBounds(0, 0, Math.Max(0, Math.Min(titleMenuWidth, ClientSize.Width - reserve - Ui(2))), TitleHeight);
        titleCommands.Invalidate(true);
        for (var i = 0; i < captionButtons.Length; i++)
        {
            var button = captionButtons[i];
            button.SetBounds(ClientSize.Width - CaptionSlot * (3 - i), 0, CaptionSlot, TitleHeight);
            button.Invalidate();
            if (i != 1) continue;
            var name = WindowState == FormWindowState.Maximized ? L("Restaurar", "Restore") : L("Maximizar", "Maximize");
            if (name == button.AccessibleName) continue;
            button.AccessibleName = name;
            button.Invalidate();
        }
    }

    private void ToggleFullScreen()
    {
        changingFullScreen = true;
        SuspendLayout();
        try
        {
            if (!fullScreen)
            {
                screenRestoreState = WindowState;
                screenRestoreBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                var screen = Screen.FromControl(this);
                fullScreen = true;
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                Bounds = screen.Bounds;
            }
            else
            {
                fullScreen = false;
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = screenRestoreBounds;
                WindowState = screenRestoreState;
            }
            ApplyPaneWidths();
            RefreshWindowMaterial();
        }
        finally
        {
            changingFullScreen = false;
            ResumeLayout(true);
        }
    }

    protected override void SetClientSizeCore(int width, int height)
    {
        // O caminho interno do WinForms usa a altura de uma legenda padrão.
        if (usesCustomFrame && !fullScreen)
            Size = SizeFromClientSize(new Size(width, height));
        else
            base.SetClientSizeCore(width, height);
    }

    protected override Size SizeFromClientSize(Size clientSize)
    {
        var size = base.SizeFromClientSize(clientSize);
        if (usesCustomFrame && !fullScreen)
        {
            var dpi = (uint)DeviceDpi;
            size.Height -= GetSystemMetricsForDpi(4, dpi); // SM_CYCAPTION
            if (WindowState == FormWindowState.Normal)
                size.Height -= Math.Max(0, NativeResizeFrame(33, dpi) - RestoredTopInset);
        }
        return size;
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        if (!Theme.HighContrast)
        {
            AmberTheme.PaintRoot(this, e.Graphics, e.ClipRectangle, ClientRectangle);
            return;
        }

        base.OnPaintBackground(e);
        if (!fullScreen) AmberTheme.PaintChrome(this, e.Graphics, new Rectangle(0, 0, ClientSize.Width, TitleHeight));
    }

    private void PaintCaption(Graphics graphics, Rectangle bounds, int hit)
    {
        graphics.SmoothingMode = SmoothingMode.AntiAlias;
        var active = captionHover == hit;
        var pressed = active && captionPressed == hit;
        var close = hit == 20;
        if (active)
        {
            var color = Theme.HighContrast ? SystemColors.Highlight
                : close ? (pressed ? Color.FromArgb(167, 38, 27) : Color.FromArgb(196, 43, 28))
                : pressed ? Theme.Pressed : Theme.Hover;
            using var hover = new SolidBrush(color);
            if (close)
                graphics.FillRectangle(hover, bounds);
            else if (bounds.Width > Ui(4) && bounds.Height > Ui(6))
            {
                var inset = Rectangle.Inflate(bounds, -Ui(2), -Ui(3));
                using var shape = AmberTheme.Rounded(inset, Ui(TitleCornerRadius));
                graphics.FillPath(hover, shape);
            }
        }

        var size = Ui(AmberTheme.CaptionIconSize);
        var x = bounds.Left + (bounds.Width - size) / 2;
        var y = bounds.Top + (bounds.Height - size) / 2;
        var ink = active && Theme.HighContrast ? SystemColors.HighlightText : active && close ? Color.White : Theme.Ink;
        var glyph = hit == 8 ? FluentIcon.CaptionMinimize : hit == 9 ? FluentIcon.CaptionMaximize : FluentIcon.CaptionClose;
        if (hit == 9 && WindowState == FormWindowState.Maximized)
        {
            var edge = Ui(3);
            var side = size / 2;
            using var restore = new Pen(ink, Math.Max(1, DeviceDpi / 96f));
            var box = new Rectangle(x + edge, y + edge, side, side);
            graphics.DrawLines(restore, [new Point(box.Left + edge, box.Top), new(box.Right, box.Top),
                new(box.Right, box.Bottom - edge)]);
            box.Offset(-edge, edge);
            graphics.DrawRectangle(restore, box);
        }
        else NavigationIcons.Draw(graphics, glyph, new RectangleF(x, y, size, size), ink);
    }

    private int HitUpperResize(Point screen)
    {
        if (!usesCustomFrame || fullScreen || !IsHandleCreated || IsZoomed(Handle) || IsIconic(Handle) ||
            !GetWindowRect(Handle, out var bounds))
            return 0;
        var dpi = GetDpiForWindow(Handle);
        if (screen.Y < bounds.Top || screen.Y >= bounds.Top + NativeResizeFrame(33, dpi) ||
            screen.X < bounds.Left || screen.X >= bounds.Right)
            return 0;
        var side = NativeResizeFrame(32, dpi);
        if (screen.X < bounds.Left + side) return 13; // HTTOPLEFT
        return screen.X >= bounds.Right - side ? 14 : 12; // HTTOPRIGHT / HTTOP
    }

    private static int NativeResizeFrame(int metric, uint dpi) =>
        GetSystemMetricsForDpi(metric, dpi) + GetSystemMetricsForDpi(92, dpi);

    private static Point HitPosition(IntPtr packed)
    {
        var value = packed.ToInt64();
        return new Point(unchecked((short)value), unchecked((short)(value >> 16)));
    }

    private int HitCaption(Point client)
    {
        if (client.Y < 0 || client.Y >= TitleHeight ||
            client.X < ClientSize.Width - CaptionSlot * 3 || client.X >= ClientSize.Width) return 0;
        return ((ClientSize.Width - 1 - client.X) / CaptionSlot) switch { 0 => 20, 1 => 9, _ => 8 };
    }

    private int HitCaptionAt(Point screen) => HitUpperResize(screen) == 0 ? HitCaption(PointToClient(screen)) : 0;

    private void InvokeCaption(int hit)
    {
        var command = hit switch
        {
            8 => 0xF020,
            9 when WindowState == FormWindowState.Maximized => 0xF120,
            9 => 0xF030,
            20 => 0xF060,
            _ => 0
        };
        if (command != 0) SendMessage(Handle, 0x0112, command, IntPtr.Zero);
    }

    private void SetCaptionHover(int hit)
    {
        if (hit == captionHover) return;
        captionHover = hit;
        InvalidateCaption();
    }

    protected override void WndProc(ref System.Windows.Forms.Message message)
    {
        if (message.Msg == 0x0231) liveResizeStart = ClientSize; // WM_ENTERSIZEMOVE
        if (message.Msg == 0x0232) // WM_EXITSIZEMOVE
        {
            var initialSize = liveResizeStart;
            liveResizeStart = null;
            if (initialSize is { } size && size != ClientSize) Invalidate(true);
        }

        if (!usesCustomFrame || fullScreen)
        {
            base.WndProc(ref message);
            return;
        }

        const int systemCommand = 0x0112; // WM_SYSCOMMAND
        if (message.Msg == systemCommand && (message.WParam.ToInt64() & 0xFFF0) == 0xF030 &&
            nativeWindowState == FormWindowState.Normal && !changingFullScreen && !composingMaximize)
        {
            MaximizeComposited(ref message);
            return;
        }

        const int positionChanging = 0x0046; // WM_WINDOWPOSCHANGING
        if (message.Msg == positionChanging && message.LParam != IntPtr.Zero && !changingFullScreen &&
            !IsIconic(message.HWnd) && IsZoomed(message.HWnd) != (nativeWindowState == FormWindowState.Maximized) &&
            !composingMaximize)
        {
            var position = Marshal.PtrToStructure<WindowPosition>(message.LParam);
            const uint noSize = 0x0001; // SWP_NOSIZE
            const uint noRedraw = 0x0008; // SWP_NOREDRAW
            if ((position.Flags & noSize) == 0)
            {
                // A próxima pintura usa a geometria definitiva dos controles filhos.
                position.Flags |= noRedraw;
                nativeRedrawPending = true;
                Marshal.StructureToPtr(position, message.LParam, false);
            }
        }

        const int positionChanged = 0x0047; // WM_WINDOWPOSCHANGED
        if (message.Msg == positionChanged)
        {
            LayoutNativeWindowPosition(ref message);
            return;
        }

        const int calculateClient = 0x0083; // WM_NCCALCSIZE
        if (message.Msg == calculateClient && message.LParam != IntPtr.Zero)
        {
            // Os dois formatos da mensagem começam com o RECT da área proposta.
            var proposed = Marshal.PtrToStructure<NativeBounds>(message.LParam);
            base.WndProc(ref message);
            var client = Marshal.PtrToStructure<NativeBounds>(message.LParam);
            // Na janela restaurada, o cliente pinta a faixa de resize até o contorno.
            // Maximizada ou minimizada, preserva o ajuste nativo de área de trabalho.
            var topInset = IsZoomed(message.HWnd) || IsIconic(message.HWnd)
                ? Math.Max(0, proposed.Bottom - client.Bottom) : RestoredTopInset;
            client.Top = Math.Min(client.Bottom, proposed.Top + topInset);
            Marshal.StructureToPtr(client, message.LParam, false);
            message.Result = IntPtr.Zero;
            return;
        }

        const int hitTest = 0x0084;
        const int leaveCaption = 0x02A2;
        const int moveCaption = 0x00A0;
        if (message.Msg == hitTest)
        {
            var screen = HitPosition(message.LParam);
            var resize = HitUpperResize(screen);
            if (resize != 0) { message.Result = resize; return; }
            var client = PointToClient(screen);
            var hit = HitCaption(client);
            if (hit != 0) { message.Result = hit; return; }
            if (client.Y >= 0 && client.Y < TitleHeight && !titleCommands.Bounds.Contains(client))
            {
                message.Result = 2;
                return;
            }
            if (DwmDefWindowProc(message.HWnd, (uint)message.Msg, message.WParam, message.LParam, out var handled) &&
                handled.ToInt32() is not (8 or 9 or 20))
            {
                message.Result = handled;
                return;
            }
        }
        if (message.Msg == moveCaption)
        {
            var hit = HitCaptionAt(Cursor.Position);
            SetCaptionHover(hit);
            if (hit != 0)
            {
                var track = new TrackMouse { Size = (uint)Marshal.SizeOf<TrackMouse>(), Flags = 0x12, Window = message.HWnd };
                TrackMouseEvent(ref track);
            }
        }
        if (message.Msg == leaveCaption) SetCaptionHover(0);
        if (message.Msg is 0x00A1 or 0x00A3 && HitCaptionAt(Cursor.Position) is var pressed && pressed != 0)
        {
            captionPressed = pressed;
            SetCaptionHover(pressed);
            Capture = true;
            InvalidateCaption();
            message.Result = IntPtr.Zero;
            return;
        }
        if (message.Msg is 0x0202 or 0x00A2 && captionPressed != 0)
        {
            var hit = captionPressed;
            captionPressed = 0;
            Capture = false;
            SetCaptionHover(HitCaptionAt(Cursor.Position));
            InvalidateCaption();
            if (hit == captionHover) InvokeCaption(hit);
            return;
        }
        if (message.Msg == 0x0215 && captionPressed != 0)
        {
            captionPressed = 0;
            InvalidateCaption();
        }
        base.WndProc(ref message);
        if (message.Msg == 0x0024 && message.LParam != IntPtr.Zero)
            ConstrainToWorkArea(message.HWnd, message.LParam);
        if (message.Msg is 0x031A or 0x031E or 0x0015 or 0x001A && IsHandleCreated)
        {
            if (Theme.HighContrast != appliedHighContrast)
            {
                appliedHighContrast = Theme.HighContrast;
                RefreshControlContrast();
            }
            RefreshWindowMaterial();
        }
    }

    private void MaximizeComposited(ref System.Windows.Forms.Message message)
    {
        const int styleIndex = -16; // GWL_STYLE
        const int extendedStyleIndex = -20; // GWL_EXSTYLE
        const int composited = 0x02000000; // WS_EX_COMPOSITED
        const int clipChildren = 0x02000000; // WS_CLIPCHILDREN
        var window = message.HWnd;
        var style = GetWindowLong(window, styleIndex);
        var extended = GetWindowLong(window, extendedStyleIndex);
        composingMaximize = true;
        SetWindowLong(window, extendedStyleIndex, extended | composited);
        SetWindowLong(window, styleIndex, style & ~clipChildren);
        const uint present = 0x0181; // RDW_INVALIDATE | RDW_ALLCHILDREN | RDW_UPDATENOW
        try
        {
            // Entrega ao compositor tanto a superfície de origem quanto a do novo layout.
            RedrawWindow(window, IntPtr.Zero, IntPtr.Zero, present);
            DwmFlush();
            base.WndProc(ref message);
            if (IsHandleCreated && Handle == window && IsZoomed(window))
            {
                RedrawWindow(window, IntPtr.Zero, IntPtr.Zero, present);
                DwmFlush();
            }
        }
        finally
        {
            if (IsHandleCreated && Handle == window)
            {
                // Restaura o recorte de pintura sem alterar os bits de estado do Windows.
                SetWindowLong(window, styleIndex, GetWindowLong(window, styleIndex) | (style & clipChildren));
                SetWindowLong(window, extendedStyleIndex, (GetWindowLong(window, extendedStyleIndex) & ~composited) | (extended & composited));
            }
            composingMaximize = false;
        }
    }

    private void LayoutNativeWindowPosition(ref System.Windows.Forms.Message message)
    {
        if (applyingNativeWindowState)
        {
            base.WndProc(ref message);
            return;
        }

        var iconic = IsIconic(message.HWnd);
        var state = iconic ? FormWindowState.Minimized :
            IsZoomed(message.HWnd) ? FormWindowState.Maximized : FormWindowState.Normal;
        var stateChanged = state != nativeWindowState;
        nativeWindowState = state;
        if (changingFullScreen)
        {
            base.WndProc(ref message);
            return;
        }

        // Mantém o último tamanho útil enquanto a janela está minimizada e
        // aplica as medidas dos painéis juntas quando o Windows muda o estado.
        if ((iconic || stateChanged) && !nativeLayoutSuspended)
        {
            SuspendLayout();
            nativeLayoutSuspended = true;
        }

        var needsLayout = stateChanged && !iconic;
        Control[] panes = needsLayout
            ? [sideArea, navigation, conversationPage, threadHeader, readingColumn, conversationView, faceHost, composer]
            : [];
        foreach (var pane in panes) pane.SuspendLayout();

        applyingNativeWindowState = needsLayout;
        try
        {
            base.WndProc(ref message);
            if (needsLayout)
            {
                ResizeTitleForClient();
                ApplyPaneWidths();
            }
        }
        finally
        {
            try
            {
                if (!iconic && nativeLayoutSuspended)
                {
                    nativeLayoutSuspended = false;
                    ResumeLayout(true);
                }
            }
            finally
            {
                try { ResumeNativePanes(panes); }
                finally { applyingNativeWindowState = false; }
            }
        }

        if ((needsLayout || nativeRedrawPending) && Visible && !iconic && !composingMaximize)
        {
            const uint invalidateChildren = 0x0081; // RDW_INVALIDATE | RDW_ALLCHILDREN
            const uint updateNow = 0x0100; // RDW_UPDATENOW
            const uint redrawFrame = 0x0400; // RDW_FRAME
            var flags = invalidateChildren | (nativeRedrawPending ? redrawFrame : 0);
            if (RedrawWindow(message.HWnd, IntPtr.Zero, IntPtr.Zero, flags | updateNow) ||
                RedrawWindow(message.HWnd, IntPtr.Zero, IntPtr.Zero, flags))
                nativeRedrawPending = false;
        }
    }

    private static void ResumeNativePanes(Control[] panes)
    {
        Exception? failure = null;
        foreach (var pane in panes)
        {
            try { pane.ResumeLayout(true); }
            catch (Exception error) { failure ??= error; }
        }
        if (failure is not null)
            System.Runtime.ExceptionServices.ExceptionDispatchInfo.Capture(failure).Throw();
    }

    private void RefreshControlContrast()
    {
        var controls = Descendants(this).Prepend(this).Where(control => control is not FluentButton { Tone: ButtonTone.Swatch }).ToArray();
        if (Theme.HighContrast)
            foreach (var control in controls) normalControlColors.GetValue(control, item => [item.BackColor, item.ForeColor]);
        foreach (var control in controls)
        {
            if (Theme.HighContrast)
            {
                if (control.BackColor.A == byte.MaxValue) control.BackColor = SystemColors.Window;
                control.ForeColor = SystemColors.WindowText;
            }
            else if (normalControlColors.TryGetValue(control, out var normal))
            {
                control.BackColor = normal[0];
                control.ForeColor = normal[1];
                normalControlColors.Remove(control);
            }
        }
        titleMenu.BackColor = Theme.TitleSurface;
        titleMenu.ForeColor = Theme.Pick(AmberTheme.TitleInk, SystemColors.MenuText);
        taskInput.BackColor = Theme.ComposerFill;
        Invalidate(true);
    }

    private void InvalidateCaption()
    {
        foreach (var button in captionButtons) button.Invalidate();
    }

    private sealed class TitleResizePassThrough : NativeWindow
    {
        private readonly MainWindow owner;

        internal TitleResizePassThrough(MainWindow owner, Control child)
        {
            this.owner = owner;
            child.HandleCreated += (_, _) => AssignHandle(child.Handle);
            child.HandleDestroyed += (_, _) => { if (Handle != IntPtr.Zero) ReleaseHandle(); };
            if (child.IsHandleCreated) AssignHandle(child.Handle);
        }

        protected override void WndProc(ref System.Windows.Forms.Message message)
        {
            if (message.Msg == 0x0084 && owner.HitUpperResize(HitPosition(message.LParam)) != 0)
            {
                message.Result = -1; // HTTRANSPARENT: o HWND principal redimensiona.
                return;
            }
            base.WndProc(ref message);
        }
    }

    private sealed class CaptionButton : Button
    {
        private readonly MainWindow owner;
        private readonly int hit;

        public CaptionButton(MainWindow owner, int hit, string name)
        {
            this.owner = owner;
            this.hit = hit;
            AccessibleName = name;
            TabStop = false;
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint, true);
            Click += (_, _) => owner.InvokeCaption(hit);
        }

        protected override void OnPaintBackground(PaintEventArgs e) { }

        protected override void OnPaint(PaintEventArgs e)
        {
            if (Width < 1 || Height < 1) return;
            using var pixels = new Bitmap(Width, Height, System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            using (var graphics = Graphics.FromImage(pixels))
            {
                AmberTheme.PaintChrome(this, graphics, ClientRectangle);
                owner.PaintCaption(graphics, ClientRectangle, hit);
            }
            e.Graphics.DrawImageUnscaled(pixels, Point.Empty);
        }

        protected override void WndProc(ref System.Windows.Forms.Message message)
        {
            // A janela principal devolve HTMAXBUTTON ao shell ao passar sobre este controle.
            if (message.Msg == 0x0084) { message.Result = -1; return; }
            base.WndProc(ref message);
        }
    }

    private sealed class TitleMenuStrip : MenuStrip
    {
        private readonly System.Windows.Forms.Timer hoverTimer = new() { Interval = 15 };
        private readonly Dictionary<ToolStripItem, float> progress = [];
        private ToolStripItem? hovered;

        public TitleMenuStrip() => hoverTimer.Tick += (_, _) => UpdateHover();

        internal void TrackHover()
        {
            foreach (ToolStripItem item in Items)
            {
                progress.Add(item, 0);
                item.MouseEnter += (_, _) => SetHovered(item);
                item.MouseLeave += (_, _) => { if (hovered == item) SetHovered(null); };
            }
        }

        private void SetHovered(ToolStripItem? item)
        {
            hovered = item;
            UpdateHover();
        }

        private void UpdateHover()
        {
            if (Disposing || IsDisposed) return;
            var changing = false;
            foreach (ToolStripItem item in Items)
            {
                var current = progress[item];
                var target = item == hovered ? 1f : 0f;
                if (current == target) continue;
                var next = Theme.AnimateMenus ? Math.Clamp(current + Math.Sign(target - current) / 6f, 0, 1) : target;
                progress[item] = next;
                item.Invalidate();
                changing |= next != target;
            }
            hoverTimer.Enabled = changing;
        }

        internal float HoverAmount(ToolStripItem item) => progress.GetValueOrDefault(item);

        internal bool HasKeyboardFocus(ToolStripItem item) =>
            item.Selected && !item.Pressed && (ShowKeyboardCues || item != hovered);

        protected override void Dispose(bool disposing)
        {
            if (disposing) hoverTimer.Dispose();
            base.Dispose(disposing);
        }
    }

    private sealed class TitleMenuRenderer(MainWindow owner) : ToolStripProfessionalRenderer
    {
        protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e)
        {
            AmberTheme.PaintChrome(e.ToolStrip, e.Graphics, e.AffectedBounds);
        }

        protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e) { }

        protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
        {
            if (Theme.HighContrast && (e.Item.Pressed || owner.titleMenu.HasKeyboardFocus(e.Item) ||
                owner.titleMenu.HoverAmount(e.Item) > 0))
                e.TextColor = SystemColors.HighlightText;
            base.OnRenderItemText(e);
        }

        protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
        {
            var menu = owner.titleMenu;
            var focus = menu.HasKeyboardFocus(e.Item);
            var amount = e.Item.Pressed ? 1f : focus ? 0.75f : menu.HoverAmount(e.Item);
            if (amount <= 0 || e.Item.Width < 4 || e.Item.Height < 4) return;
            var bounds = new Rectangle(1, 1, e.Item.Width - 3, e.Item.Height - 3);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using var shape = AmberTheme.Rounded(bounds, owner.Ui(TitleCornerRadius));
            var alpha = e.Item.Pressed ? 22 : (int)Math.Round(14 * amount);
            using var highlight = new SolidBrush(Theme.HighContrast
                ? SystemColors.Highlight
                : Color.FromArgb(alpha, Color.White));
            e.Graphics.FillPath(highlight, shape);
            if (focus)
            {
                using var ring = new Pen(Theme.Gold, Math.Max(1, owner.Ui(1)));
                e.Graphics.DrawPath(ring, shape);
            }
        }
    }

    private static void ConstrainToWorkArea(IntPtr window, IntPtr data)
    {
        var monitor = MonitorFromWindow(window, 2);
        var values = new MonitorDetails { Size = Marshal.SizeOf<MonitorDetails>() };
        if (monitor == IntPtr.Zero || !GetMonitorInfo(monitor, ref values)) return;
        var area = Marshal.PtrToStructure<MinMax>(data);
        var dpi = GetDpiForWindow(window);
        var frameX = NativeResizeFrame(32, dpi);
        var frameY = NativeResizeFrame(33, dpi);
        area.MaxPosition = new Point(values.Work.Left - values.Monitor.Left - frameX,
            values.Work.Top - values.Monitor.Top - frameY);
        area.MaxSize = new Point(values.Work.Right - values.Work.Left + frameX * 2,
            values.Work.Bottom - values.Work.Top + frameY * 2);
        Marshal.StructureToPtr(area, data, false);
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct WindowPosition
    {
        public IntPtr Window, InsertAfter;
        public int X, Y, Width, Height;
        public uint Flags;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct NativeBounds { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MonitorDetails { public int Size; public NativeBounds Monitor, Work; public uint Flags; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MinMax { public Point Reserved, MaxSize, MaxPosition, MinTrack, MaxTrack; }

    [DllImport("user32")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsIconic(IntPtr window);

    [DllImport("user32")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsZoomed(IntPtr window);

    [DllImport("user32")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool RedrawWindow(IntPtr window, IntPtr bounds, IntPtr region, uint flags);

    [DllImport("user32")]
    private static extern IntPtr MonitorFromWindow(IntPtr window, uint flags);

    [DllImport("user32", EntryPoint = "GetMonitorInfoW")]
    private static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorDetails details);

    [DllImport("user32")]
    private static extern int GetSystemMetricsForDpi(int index, uint dpi);

    [DllImport("user32")]
    private static extern uint GetDpiForWindow(IntPtr window);

    [DllImport("user32")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetWindowRect(IntPtr window, out NativeBounds bounds);

    [DllImport("dwmapi")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool DwmDefWindowProc(IntPtr window, uint message, IntPtr w, IntPtr l, out IntPtr result);

    [StructLayout(LayoutKind.Sequential)]
    private struct TrackMouse { public uint Size, Flags; public IntPtr Window; public uint HoverTime; }

    [DllImport("user32")]
    private static extern bool TrackMouseEvent(ref TrackMouse info);

    [DllImport("user32", EntryPoint = "GetWindowLongW")]
    private static extern int GetWindowLong(IntPtr window, int index);

    [DllImport("user32", EntryPoint = "SetWindowLongW")]
    private static extern int SetWindowLong(IntPtr window, int index, int value);

    [DllImport("dwmapi")]
    private static extern int DwmFlush();

    [DllImport("user32", EntryPoint = "SendMessageW")]
    private static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr key, IntPtr data);

    [DllImport("user32")]
    private static extern IntPtr GetFocus();
}
