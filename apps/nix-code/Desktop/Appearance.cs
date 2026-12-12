using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Runtime.CompilerServices;

namespace NixCode;

internal enum FluentIcon
{
    Appearance = -11, Diff = -10, Download = -9, Diagnostics = -8, Model = -7, CaptionRestore = -6,
    Projects = -5, Redo = -4, CaptionClose = -3, CaptionMaximize = -2, CaptionMinimize = -1,
    None = 0, Menu = 0xE700, Add = 0xE710, Find = 0xE721, Filter = 0xE71C, Folder = 0xE8B7, Pin = 0xE718, History = 0xE81C,
    Settings = 0xE713, Person = 0xE77B, Attach = 0xE723, Send = 0xE724, Stop = 0xE71A, File = 0xE8A5,
    Terminal = 0xE756, Task = 0xE9D5, Shield = 0xEA18, Options = 0xE712, Remove = 0xE711,
    Down = 0xE70D, Up = 0xE70E, Back = 0xE72B, Forward = 0xE72A, Globe = 0xE774, Refresh = 0xE72C,
    SendFill = 0xE725, SendUp = 0xE74A, Home = 0xE80F, Chat = 0xE8BD, Compose = 0xE70F,
    Pane = 0xE8A0, Cut = 0xE8C6, Copy = 0xE8C8, Paste = 0xE77F, SelectAll = 0xE8B3, Save = 0xE74E, Undo = 0xE7A7, Favorite = 0xE734, Info = 0xE946, Code = 0xE943, Exit = 0xF3B1, Minus = 0xE738
}

internal enum ButtonTone { Quiet, Surface, Primary, Avatar, Home, Swatch }

internal static class Theme
{
    public static bool HighContrast => SystemInformation.HighContrast;
    public static Color Canvas => Pick(AmberTheme.Conversation, SystemColors.Window);
    public static Color Panel => Pick(AmberTheme.Surface, SystemColors.Control);
    public static Color Control => Pick(AmberTheme.Cocoa, SystemColors.Control);
    public static Color TitleSurface => Pick(AmberTheme.TitleSurface, SystemColors.Control);
    public static Color PopupSurface => Pick(AmberTheme.Cocoa, SystemColors.Menu);
    public static Color PopupEdge => Pick(AmberTheme.Composite(AmberTheme.GlassEdge, PopupSurface), SystemColors.MenuText);
    public static Color ScrollThumb => Pick(AmberTheme.ScrollThumb, SystemColors.WindowText);
    public static Color ComposerFill => Pick(AmberTheme.Composer, SystemColors.Control);
    public static Color ComposerStroke => Pick(AmberTheme.ComposerEdge, SystemColors.ControlDark);
    public static Color AvatarFill => Pick(AmberTheme.Avatar, SystemColors.Highlight);
    public static Color Hover => Pick(AmberTheme.Composite(Color.FromArgb(13, Color.White), Control), SystemColors.Highlight);
    public static Color Pressed => Pick(AmberTheme.Composite(Color.FromArgb(24, Color.White), Control), SystemColors.Highlight);
    public static Color Edge => Pick(AmberTheme.Composite(AmberTheme.GlassEdge, Control), SystemColors.ControlDark);
    public static Color FieldEdge => Pick(AmberTheme.Composite(Color.FromArgb(64, AmberTheme.GlassEdge), AmberTheme.Surface), SystemColors.WindowText);
    public static Color Ink => Pick(AmberTheme.Text, SystemColors.WindowText);
    public static Color Muted => Pick(AmberTheme.Muted, SystemColors.WindowText);
    public static Color Gold => Pick(AmberTheme.Amber, SystemColors.Highlight);
    internal static bool ReducedMotion;
    internal static bool Animate => !HighContrast && !ReducedMotion && SystemInformation.IsMenuAnimationEnabled;
    internal static bool AnimateMenus => Animate && DarkTitleBar.AllowsClientAnimation;
    public static Color Error => Pick("#FFB2A3", SystemColors.WindowText);
    public static Color Online => Pick("#97D3FF", SystemColors.WindowText);
    public static Color Execution => Pick("#8DE8A7", SystemColors.WindowText);
    public const int ControlRadius = 7;
    public const int SurfaceRadius = 16;
    private static readonly string FontName = Family("Segoe UI Variable Text", "Segoe UI");
    private static readonly string IconName = Family("Segoe Fluent Icons", "Segoe MDL2 Assets");
    public static readonly Font Sans = AmberFonts.Create(FontName, 10);
    public static readonly Font Semibold = AmberFonts.Create(FontName, 10, FontStyle.Bold);
    public static readonly Font Brand = AmberFonts.Create(FontName, 17, FontStyle.Bold);
    public static readonly Font Subtitle = AmberFonts.Create(FontName, 13, FontStyle.Bold);
    public static readonly Font SettingsTitle = AmberFonts.Create(FontName, 18, FontStyle.Bold);
    public static readonly Font Input = AmberFonts.Create(FontName, 11);
    public static readonly Font Small = AmberFonts.Create(FontName, 9);
    public static readonly Font Icon = new(IconName, 13, FontStyle.Regular, GraphicsUnit.Point);
    public static readonly Font Code = new("Consolas", 10);

    private static string Family(string first, string fallback)
    {
        using var installed = new InstalledFontCollection();
        return installed.Families.Any(family => family.Name == first) ? first : fallback;
    }

    private static Color Pick(string hex, Color accessible) => Pick(ColorTranslator.FromHtml(hex), accessible);
    internal static Color Pick(Color color, Color accessible) => HighContrast ? accessible : color;

    private sealed class ColorBinding
    {
        public Func<Color>? Background;
        public Func<Color>? Foreground;
    }

    private static readonly ConditionalWeakTable<Control, ColorBinding> ControlColors = new();
    private static readonly HashSet<ToolStripDropDown> OpenPopups = [];

    internal static T WithColors<T>(this T control, Func<Color>? background = null, Func<Color>? foreground = null)
        where T : Control
    {
        var colors = ControlColors.GetOrCreateValue(control);
        if (background is not null) colors.Background = background;
        if (foreground is not null) colors.Foreground = foreground;
        RefreshColors(control);
        return control;
    }

    internal static void RefreshColors(Control control)
    {
        if (!ControlColors.TryGetValue(control, out var colors)) return;
        if (colors.Background is { } background)
        {
            var color = background();
            if (color != control.BackColor) control.BackColor = color;
        }
        if (colors.Foreground is { } foreground)
        {
            var color = foreground();
            if (color != control.ForeColor) control.ForeColor = color;
        }
    }

    internal static void RefreshOpenPopups()
    {
        foreach (var popup in OpenPopups.ToArray())
        {
            popup.BackColor = PopupSurface;
            popup.ForeColor = Ink;
            DarkTitleBar.RefreshPopupTint(popup);
            popup.Invalidate(true);
        }
    }

    public static FluentButton Button(string title, Action click, bool accent = false, FluentIcon icon = FluentIcon.None)
    {
        var button = new FluentButton
        {
            Text = title, Glyph = icon, Tone = accent ? ButtonTone.Primary : ButtonTone.Quiet, AutoSize = true,
            MinimumSize = new(32, 32), Margin = new(0, 1, 4, 1), Padding = new(10, 0, 10, 0)
        };
        button.Click += (_, _) => click();
        return button;
    }

    public static FluentButton IconButton(string accessibleName, FluentIcon glyph, Action click, bool accent = false)
    {
        var button = Button("", click, accent, glyph);
        button.AutoSize = false;
        button.Size = new Size(38, 38);
        button.AccessibleName = accessibleName;
        Tooltip.SetToolTip(button, accessibleName);
        button.Disposed += (_, _) => Tooltip.SetToolTip(button, null);
        return button;
    }

    private static readonly ToolTip Tooltip = new() { ShowAlways = true };
    public static void Describe(Control control, string meaning) => Tooltip.SetToolTip(control, meaning);

    public static FlowLayoutPanel Row(params Control[] controls)
    {
        var row = new FlowLayoutPanel
        {
            FlowDirection = FlowDirection.LeftToRight, WrapContents = false, AutoSize = true,
            Padding = new(8, 5, 5, 5), Dock = DockStyle.Top
        };
        row.Controls.AddRange(controls);
        return row;
    }

    public static Label Label(string text, bool muted = false) => new Label
    {
        Text = text, AutoSize = true, Margin = new(0, 7, 8, 0), Font = Sans
    }.WithColors(foreground: () => muted ? Muted : Ink);

    public static TextBox Field(string placeholder = "") => new TextBox
    {
        BorderStyle = BorderStyle.FixedSingle, PlaceholderText = placeholder,
        Font = Sans, Margin = new(0, 3, 6, 0)
    }.WithColors(() => Control, () => Ink);

    public static RichTextBox TextPanel(bool code = false) => new RichTextBox
    {
        Dock = DockStyle.Fill, Font = code ? Code : Sans,
        BorderStyle = BorderStyle.None, ReadOnly = true, WordWrap = !code,
        HideSelection = false, DetectUrls = false, ScrollBars = RichTextBoxScrollBars.Both
    }.WithColors(() => Canvas, () => Ink);

    public static ContextMenuStrip Menu(bool compactRows = false)
    {
        var menu = new ContextMenuStrip();
        StylePopup(menu, compactRows);
        return menu;
    }

    public static void StyleSubmenu(ToolStripDropDownItem item, bool compactRows = false) => StylePopup(item.DropDown, compactRows);

    private static void StylePopup(ToolStripDropDown popup, bool compactRows)
    {
        popup.BackColor = PopupSurface;
        popup.ForeColor = Ink;
        popup.Font = Sans;
        popup.Renderer = new PopupRenderer(popup) { RoundedEdges = true };
        popup.Opening += (_, _) =>
        {
            popup.BackColor = PopupSurface;
            popup.ForeColor = Ink;
            ApplyMenuSpacing(popup, compactRows);
            popup.Tag = DarkTitleBar.ExposeMenu(popup.Handle);
        };
        popup.Opened += (_, _) =>
        {
            OpenPopups.Add(popup);
            UpdateMenuShape(popup);
            foreach (var label in popup.Controls.OfType<Label>().Where(label => label.Image is not null))
                StyleMenuScrollLabel(popup, label);
            foreach (var y in new[] { 3, popup.Height - 4 })
                if (popup.GetItemAt(popup.Width / 2, y) is ToolStripControlHost { Control: Label { Image: not null } label })
                    StyleMenuScrollLabel(popup, label);
        };
        popup.Closed += (_, _) => OpenPopups.Remove(popup);
        popup.Disposed += (_, _) => OpenPopups.Remove(popup);
        popup.SizeChanged += (_, _) => { if (popup.Visible) UpdateMenuShape(popup); };
        popup.ControlAdded += (_, args) =>
        {
            // The native scrolling controls are image labels hosted by the drop-down.
            if (args.Control is Label { Image: not null } label) StyleMenuScrollLabel(popup, label);
        };
    }

    private static void StyleMenuScrollLabel(ToolStripDropDown popup, Label label)
    {
        if (label.Tag is Bitmap) return;
        var spacer = new Bitmap(1, popup.LogicalToDeviceUnits(10));
        label.Tag = label.Image = spacer;
        label.Disposed += (_, _) => spacer.Dispose();
        label.Paint += (_, e) => PaintMenuScrollButton(popup, label, e.Graphics);
        label.MouseEnter += (_, _) => label.Invalidate();
        label.MouseLeave += (_, _) => label.Invalidate();
    }

    private static void PaintMenuScrollButton(ToolStripDropDown popup, Label button, Graphics graphics)
    {
        if (DarkTitleBar.IsMenuTranslucent(popup)) DarkTitleBar.ClearGlass(graphics, button.ClientRectangle);
        else graphics.Clear(PopupSurface);

        if (!button.Enabled && !HighContrast) return;
        var center = new PointF(button.Width / 2f, button.Height / 2f);
        var unit = popup.DeviceDpi / 96f;
        var up = button.Top < popup.Height / 2;
        var direction = up ? -1 : 1;
        var hovered = button.Enabled && button.ClientRectangle.Contains(button.PointToClient(Cursor.Position));
        graphics.SmoothingMode = SmoothingMode.AntiAlias;
        if (hovered)
        {
            using var selected = new SolidBrush(HighContrast ? SystemColors.Highlight : Color.FromArgb(24, AmberTheme.Amber));
            using var pill = AmberTheme.Rounded(new RectangleF(center.X - 15 * unit, 1, 30 * unit, button.Height - 2), 6 * unit);
            graphics.FillPath(selected, pill);
        }
        using var ink = new Pen(HighContrast
            ? !button.Enabled ? SystemColors.GrayText : hovered ? SystemColors.HighlightText : SystemColors.MenuText
            : hovered ? Gold : Muted, 1.4f * unit) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round };
        graphics.DrawLines(ink, [new PointF(center.X - 4 * unit, center.Y - 2 * unit * direction),
            new PointF(center.X, center.Y + 2 * unit * direction), new PointF(center.X + 4 * unit, center.Y - 2 * unit * direction)]);
    }

    internal static void ApplyMenuSpacing(ToolStripDropDown popup, bool compactRows)
    {
        var pad = popup.LogicalToDeviceUnits(AmberTheme.MenuInset);
        var vertical = popup.LogicalToDeviceUnits(compactRows ? 5 : 6);
        var iconSlot = popup.LogicalToDeviceUnits(20);
        popup.SuspendLayout();
        try
        {
            popup.Padding = new Padding(pad);
            popup.ImageScalingSize = new Size(iconSlot, iconSlot);
            foreach (ToolStripItem item in popup.Items)
                if (item is ToolStripMenuItem)
                    item.Padding = new Padding(popup.LogicalToDeviceUnits(12), vertical, popup.LogicalToDeviceUnits(12), vertical);
        }
        finally { popup.ResumeLayout(); }
    }

    private static void UpdateMenuShape(ToolStripDropDown popup)
    {
        var previous = popup.Region;
        if (DarkTitleBar.IsMenuTranslucent(popup) || SystemInformation.HighContrast || popup.Width < 2 || popup.Height < 2)
            popup.Region = null;
        else
        {
            using var shape = AmberTheme.Rounded(popup.ClientRectangle, popup.LogicalToDeviceUnits(AmberTheme.FlyoutRadius));
            popup.Region = new Region(shape);
        }
        previous?.Dispose();
    }

    internal static void SetMenuIcon(ToolStripMenuItem item, FluentIcon glyph)
    {
        var slot = new Bitmap(20, 20);
        item.Image = slot;
        item.Tag = glyph;
        item.Disposed += (_, _) => slot.Dispose();
    }

    public static ComboBox Combo(params string[] choices)
    {
        var box = new ComboBox
        {
            DropDownStyle = ComboBoxStyle.DropDownList, FlatStyle = FlatStyle.Flat,
            Font = Sans, Margin = new(0, 3, 6, 0)
        }.WithColors(() => Control, () => Ink);
        box.Items.AddRange(choices);
        if (choices.Length > 0) box.SelectedIndex = 0;
        return box;
    }

    public static void Place(Panel parent, Control body, params Control[] rows)
    {
        parent.WithColors(() => Panel);
        parent.Controls.Add(body);
        foreach (var control in rows.Reverse()) parent.Controls.Add(control);
    }

    internal static Color SurfaceBehind(Control control)
    {
        for (var parent = control.Parent; parent is not null; parent = parent.Parent)
        {
            if (parent is RoundedSurface surface) return Pick(surface.Fill(), SystemColors.Control);
            if (parent.BackColor.A == byte.MaxValue) return parent.BackColor;
        }
        return Canvas;
    }

    internal static void PaintBehind(Control control, Graphics graphics)
    {
        if (AmberTheme.IsOnSidebar(control))
            AmberTheme.PaintSidebar(control, graphics, control.ClientRectangle);
        else
        {
            var surface = control.Parent;
            while (surface is { BackColor.A: 0 }) surface = surface.Parent;
            if (surface is AmberContentPanel) AmberTheme.PaintContent(control, graphics, control.ClientRectangle);
            else graphics.Clear(SurfaceBehind(control));
        }
    }

    private sealed class PopupRenderer : ToolStripProfessionalRenderer
    {
        private const int RevealMilliseconds = 140;
        private readonly ToolStripDropDown popup;
        private readonly System.Windows.Forms.Timer animation = new() { Interval = 15 };
        private long revealStarted;
        private long hoverStarted;
        private float reveal = 1;
        private float hover = 1;
        private ToolStripItem? hovered;
        private ToolStripItem? previous;

        internal PopupRenderer(ToolStripDropDown popup) : base(new MenuColors())
        {
            this.popup = popup;
            popup.Opening += (_, _) =>
            {
                revealStarted = Environment.TickCount64;
                reveal = AnimateMenus ? 0 : 1;
                if (reveal < 1) animation.Start();
            };
            popup.Closed += (_, _) => ResetMotion();
            popup.MouseMove += (_, e) => HoverItem(popup.GetItemAt(e.Location) as ToolStripMenuItem);
            popup.MouseLeave += (_, _) => HoverItem(null);
            popup.Disposed += (_, _) => animation.Dispose();
            animation.Tick += (_, _) => AdvanceMotion();
        }

        private void ResetMotion()
        {
            animation.Stop();
            reveal = hover = 1;
            hovered = previous = null;
        }

        private void HoverItem(ToolStripItem? item)
        {
            if (item is { Enabled: false }) item = null;
            if (hovered == item || popup.IsDisposed || popup.Disposing || !popup.Visible) return;
            previous = hovered;
            hovered = item;
            hover = AnimateMenus ? 0 : 1;
            hoverStarted = Environment.TickCount64;
            popup.Invalidate();
            if (hover < 1) animation.Start();
        }

        private void AdvanceMotion()
        {
            if (!popup.Visible) { ResetMotion(); return; }
            var now = Environment.TickCount64;
            var enabled = AnimateMenus;
            if (reveal < 1) reveal = enabled ? Ease(now - revealStarted, RevealMilliseconds) : 1;
            if (hover < 1) hover = enabled ? Ease(now - hoverStarted, AmberTheme.HoverMilliseconds) : 1;
            if (reveal >= 1 && hover >= 1) animation.Stop();
            popup.Invalidate();
        }

        private static float Ease(long elapsed, int duration)
        {
            var t = Math.Clamp(elapsed / (float)duration, 0, 1);
            return 1 - (1 - t) * (1 - t);
        }

        private int OpeningOffset => (int)Math.Round(popup.LogicalToDeviceUnits(3) * (1 - reveal));

        private Color RevealInk(Color color)
        {
            if (reveal >= 1 || HighContrast) return color;
            var strength = (int)Math.Round(255 * (.45 + .55 * reveal));
            return AmberTheme.Composite(Color.FromArgb(strength, color), PopupSurface);
        }

        protected override void OnRenderArrow(ToolStripArrowRenderEventArgs e)
        {
            if (e.Direction is not (ArrowDirection.Left or ArrowDirection.Right))
            {
                base.OnRenderArrow(e);
                return;
            }

            var enabled = e.Item?.Enabled != false;
            var color = enabled ? Muted : PopupEdge;
            if (HighContrast)
                color = !enabled ? SystemColors.GrayText : e.Item?.Selected == true ? SystemColors.HighlightText : SystemColors.MenuText;
            var unit = (e.Item?.Owner?.DeviceDpi ?? e.Graphics.DpiX) / 96f;
            var x = e.Item is { Owner: { } owner } item
                ? e.Direction == ArrowDirection.Right ? VisibleItemWidth(item, owner) - 16 * unit : 16 * unit
                : e.ArrowRectangle.Left + e.ArrowRectangle.Width / 2f;
            var y = (e.Item?.Height ?? e.ArrowRectangle.Height) / 2f + OpeningOffset;
            var direction = e.Direction == ArrowDirection.Right ? 1 : -1;
            using var pen = new Pen(RevealInk(color), 1.4f * unit) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round };
            var previous = e.Graphics.SmoothingMode;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.DrawLines(pen, [new PointF(x - 2 * unit * direction, y - 4 * unit),
                new PointF(x + 2 * unit * direction, y), new PointF(x - 2 * unit * direction, y + 4 * unit)]);
            e.Graphics.SmoothingMode = previous;
        }

        protected override void OnRenderItemCheck(ToolStripItemImageRenderEventArgs e)
        {
            var bounds = e.ImageRectangle;
            bounds.Y = (e.Item.Height - bounds.Height) / 2 + OpeningOffset;
            using var pen = new Pen(RevealInk(Pick(AmberTheme.SelectionGold, e.Item.Selected ? SystemColors.HighlightText : SystemColors.MenuText)),
                e.ToolStrip!.LogicalToDeviceUnits(2)) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round };
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.DrawLines(pen, [new PointF(bounds.Left + bounds.Width * .22f, bounds.Top + bounds.Height * .51f),
                new PointF(bounds.Left + bounds.Width * .43f, bounds.Top + bounds.Height * .72f),
                new PointF(bounds.Left + bounds.Width * .78f, bounds.Top + bounds.Height * .30f)]);
        }

        protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e)
        {
            if (DarkTitleBar.IsMenuTranslucent(e.ToolStrip))
                DarkTitleBar.ClearGlass(e.Graphics, e.AffectedBounds);
            else
            {
                using var fallback = new SolidBrush(PopupSurface);
                e.Graphics.FillRectangle(fallback, e.AffectedBounds);
            }
        }

        protected override void OnRenderItemImage(ToolStripItemImageRenderEventArgs e)
        {
            if (e.Item.Tag is not FluentIcon icon || e.ToolStrip is null)
            {
                base.OnRenderItemImage(e);
                return;
            }
            var size = e.ToolStrip.LogicalToDeviceUnits(17);
            var region = e.ImageRectangle;
            var color = HighContrast
                ? !e.Item.Enabled ? SystemColors.GrayText : e.Item.Selected ? SystemColors.HighlightText : SystemColors.MenuText
                : !e.Item.Enabled ? Muted : e.Item.Selected ? Gold : AmberTheme.TitleInk;
            color = RevealInk(color);
            var bounds = new RectangleF(region.Left + (region.Width - size) / 2f + e.ToolStrip.LogicalToDeviceUnits(3),
                (e.Item.Height - size) / 2f + OpeningOffset, size, size);
            if (NavigationIcons.Draw(e.Graphics, icon, bounds, color)) return;
            using var font = new Font(Icon.FontFamily, size * .91f, GraphicsUnit.Pixel);
            using var ink = new SolidBrush(color);
            using var format = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
            e.Graphics.DrawString(((char)icon).ToString(), font, ink, bounds, format);
        }

        protected override void OnRenderImageMargin(ToolStripRenderEventArgs e)
        {
            // The shared backdrop extends under the icon and check columns.
        }

        protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
        {
            if (!e.Item.Enabled) return;
            var cursor = popup.PointToClient(Cursor.Position);
            var pointer = e.Item.Bounds.Contains(cursor);
            var keyboardFocus = e.Item.Selected && !pointer;
            var amount = e.Item.Pressed || keyboardFocus || e.Item.Selected && pointer && e.Item != hovered ? 1f
                : e.Item == hovered ? hover : e.Item == previous ? 1 - hover : 0;
            if (amount <= 0) return;

            var inset = popup.LogicalToDeviceUnits(3);
            var bounds = new Rectangle(inset, 1, Math.Max(1, VisibleItemWidth(e.Item, popup) - inset * 2 - 1),
                Math.Max(1, e.Item.Height - 3));
            var radius = Math.Min(popup.LogicalToDeviceUnits(AmberTheme.MenuItemRadius), bounds.Height / 2f);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using var path = AmberTheme.Rounded(bounds, radius);
            var alpha = e.Item.Pressed ? 34 : (int)Math.Round(21 * amount);
            using var highlight = new SolidBrush(HighContrast ? SystemColors.Highlight : Color.FromArgb(alpha, AmberTheme.Amber));
            e.Graphics.FillPath(highlight, path);
            if (!HighContrast && keyboardFocus)
            {
                using var focus = new Pen(Gold, Math.Max(1, popup.LogicalToDeviceUnits(1)));
                e.Graphics.DrawPath(focus, path);
            }
        }

        protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e)
        {
            if (e.ToolStrip.Width < 3 || e.ToolStrip.Height < 3) return;
            var bounds = new Rectangle(0, 0, e.ToolStrip.Width - 1, e.ToolStrip.Height - 1);
            var radius = Math.Min(e.ToolStrip.LogicalToDeviceUnits(AmberTheme.FlyoutRadius), Math.Min(bounds.Width, bounds.Height) / 2f);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using var shape = AmberTheme.Rounded(bounds, radius);
            using var pen = new Pen(DarkTitleBar.IsMenuTranslucent(e.ToolStrip) && !HighContrast ? AmberTheme.GlassEdge : PopupEdge);
            e.Graphics.DrawPath(pen, shape);
        }

        protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e)
        {
            var inset = e.ToolStrip!.LogicalToDeviceUnits(12);
            using var border = new Pen(Pick(AmberTheme.Composite(Color.FromArgb(25, AmberTheme.GlassEdge), PopupSurface), SystemColors.MenuText));
            var y = e.Item.Height / 2;
            e.Graphics.DrawLine(border, inset, y, VisibleItemWidth(e.Item, e.ToolStrip) - inset, y);
        }

        protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
        {
            var shortcut = e.Item is ToolStripMenuItem { ShortcutKeyDisplayString: { Length: > 0 } display } item &&
                e.Text == display && e.Text != item.Text;
            var bounds = e.TextRectangle;
            bounds.Y = OpeningOffset;
            bounds.Height = e.Item.Height;
            var room = Math.Max(0, VisibleItemWidth(e.Item, popup) - bounds.X - popup.LogicalToDeviceUnits(13));
            bounds.Width = shortcut ? room : Math.Min(bounds.Width, room);
            e.TextRectangle = bounds;
            e.TextFormat = (e.TextFormat & ~(TextFormatFlags.Bottom | TextFormatFlags.WordBreak)) |
                TextFormatFlags.SingleLine | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis;
            if (shortcut)
                e.TextFormat = (e.TextFormat & ~TextFormatFlags.HorizontalCenter) | TextFormatFlags.Right;
            e.TextColor = RevealInk(!e.Item.Enabled
                ? (HighContrast ? SystemColors.GrayText : Muted)
                : HighContrast && (e.Item.Selected || e.Item == hovered) ? SystemColors.HighlightText : shortcut ? Muted : Ink);
            base.OnRenderItemText(e);
        }

        private static int VisibleItemWidth(ToolStripItem item, ToolStrip owner) =>
            Math.Min(item.Width, owner.ClientSize.Width - item.Bounds.Left);
    }

    internal class MenuColors : ProfessionalColorTable
    {
        public override Color ToolStripDropDownBackground => Control;
        public override Color MenuBorder => Edge;
        public override Color MenuItemBorder => Hover;
        public override Color MenuItemSelected => Hover;
        public override Color MenuItemSelectedGradientBegin => Hover;
        public override Color MenuItemSelectedGradientEnd => Hover;
        public override Color ImageMarginGradientBegin => Control;
        public override Color ImageMarginGradientMiddle => Control;
        public override Color ImageMarginGradientEnd => Control;
        public override Color SeparatorDark => Edge;
        public override Color SeparatorLight => Control;
    }
}

internal class FluentButton : Button
{
    private bool hover;
    private bool down;
    private bool selected;
    private System.Windows.Forms.Timer? hoverTimer;
    private float hoverAmount;
    private float hoverStart;
    private long hoverBegan;
    private FluentIcon glyph;
    private ButtonTone tone;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal FluentIcon TrailingGlyph { get; set; }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool MonogramOnly { get; set; }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool WrapTitle { get; set; }

    internal Action<Control, Graphics, Rectangle>? PaintBackdrop;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool FormField { get; set; }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int InteractionRadius { get; set; } = Theme.ControlRadius;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int IconSize { get; set; } = AmberTheme.IconSize;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal string Subtitle { get; set; } = "";

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal FluentIcon Glyph { get => glyph; set { glyph = value; Invalidate(); Parent?.PerformLayout(); } }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal ButtonTone Tone { get => tone; set { tone = value; Invalidate(); } }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool Selected
    {
        get => selected;
        set
        {
            if (selected == value) return;
            selected = value;
            Invalidate();
            if (IsHandleCreated) AccessibilityNotifyClients(AccessibleEvents.StateChange, -1);
        }
    }

    public FluentButton()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.ResizeRedraw, true);
        SetStyle(ControlStyles.DoubleBuffer | ControlStyles.OptimizedDoubleBuffer, false);
        this.WithColors(foreground: () => Theme.Ink);
        Font = Theme.Sans;
        FlatStyle = FlatStyle.Flat;
        FlatAppearance.BorderSize = 0;
        Cursor = Cursors.Hand;
    }

    public override Size GetPreferredSize(Size proposedSize)
    {
        var width = Text.Length > 0 ? TextRenderer.MeasureText(Text, Font, Size.Empty, TextFormatFlags.NoPadding).Width : 0;
        var iconWidth = Glyph == FluentIcon.None ? 0 : Dpi(22) + (width > 0 ? Dpi(6) : 0);
        return new Size(Math.Max(MinimumSize.Width, width + iconWidth + Padding.Horizontal + Dpi(7)),
            Math.Max(MinimumSize.Height, Dpi(32)));
    }

    protected override void OnMouseEnter(EventArgs e) { SetHover(true); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { down = false; SetHover(false); base.OnMouseLeave(e); }

    private void SetHover(bool value)
    {
        hover = value;
        if (!Theme.Animate)
        {
            hoverTimer?.Stop();
            hoverAmount = value ? 1 : 0;
            Invalidate();
            return;
        }
        if (hoverTimer is null)
        {
            hoverTimer = new() { Interval = 15 };
            hoverTimer.Tick += (_, _) =>
            {
                var t = Math.Clamp((Environment.TickCount64 - hoverBegan) / (float)AmberTheme.HoverMilliseconds, 0, 1);
                hoverAmount = hoverStart + ((hover ? 1 : 0) - hoverStart) * (1 - (1 - t) * (1 - t));
                if (t >= 1) hoverTimer.Stop();
                Invalidate();
            };
        }
        hoverBegan = Environment.TickCount64;
        hoverStart = hoverAmount;
        hoverTimer.Start();
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) hoverTimer?.Dispose();
        base.Dispose(disposing);
    }
    protected override void OnMouseDown(MouseEventArgs e) { down = e.Button == MouseButtons.Left; Invalidate(); base.OnMouseDown(e); }
    protected override void OnMouseUp(MouseEventArgs e) { down = false; Invalidate(); base.OnMouseUp(e); }
    protected override void OnKeyDown(KeyEventArgs e) { if (e.KeyCode == Keys.Space) { down = true; Invalidate(); } base.OnKeyDown(e); }
    protected override void OnKeyUp(KeyEventArgs e) { down = false; Invalidate(); base.OnKeyUp(e); }
    protected override void OnGotFocus(EventArgs e) { Invalidate(); base.OnGotFocus(e); }
    protected override void OnLostFocus(EventArgs e) { down = false; Invalidate(); base.OnLostFocus(e); }

    protected override void OnPaintBackground(PaintEventArgs e) { }

    protected override void OnPaint(PaintEventArgs e)
    {
        if (Width < 4 || Height < 4) return;
        using var pixels = new Bitmap(Width, Height, PixelFormat.Format32bppPArgb);
        pixels.SetResolution(DeviceDpi, DeviceDpi);
        using (var graphics = Graphics.FromImage(pixels))
        {
            if (PaintBackdrop is { } paint) paint(this, graphics, ClientRectangle);
            else Theme.PaintBehind(this, graphics);
            PaintButton(graphics);
        }
        e.Graphics.DrawImageUnscaled(pixels, Point.Empty);
    }

    private void PaintButton(Graphics graphics)
    {
        graphics.SmoothingMode = SmoothingMode.AntiAlias;
        var primary = Enabled && Tone == ButtonTone.Primary;
        var highContrastHighlight = Enabled && Theme.HighContrast && (down || hover || Selected || primary);
        var fill = highContrastHighlight ? SystemColors.Highlight :
            Tone == ButtonTone.Swatch ? Theme.Pick(BackColor, SystemColors.Control) :
            primary ? Theme.Gold : FormField ? Theme.Pick(AmberTheme.Surface, SystemColors.Window) :
            Tone == ButtonTone.Surface ? Theme.Control :
            Selected ? Color.FromArgb(9, Color.White) : Color.Transparent;
        var ink = !Enabled ? (Theme.HighContrast ? SystemColors.GrayText : Color.FromArgb(160, Theme.Muted)) :
            highContrastHighlight ? SystemColors.HighlightText :
            primary ? AmberTheme.SendInk :
            Tone == ButtonTone.Home ? Theme.Pick(AmberTheme.HomeInk, SystemColors.WindowText) :
            Theme.HighContrast ? SystemColors.ControlText : ForeColor;
        var bounds = new RectangleF(1, 1, Width - 3, Height - 3);
        var radius = Math.Min(Math.Min(bounds.Width, bounds.Height) / 2f, Dpi(Tone == ButtonTone.Home
            ? AmberTheme.HomeRadius : primary && Text.Length == 0 ? AmberTheme.SendRadius : InteractionRadius));
        using var shape = AmberTheme.Rounded(bounds, radius);
        if (Tone == ButtonTone.Home && !Theme.HighContrast)
        {
            using var tile = new LinearGradientBrush(bounds, AmberTheme.HomeLight, AmberTheme.HomeDark, 45);
            graphics.FillPath(tile, shape);
            using var rim = new Pen(Color.FromArgb(28, AmberTheme.HomeInk));
            graphics.DrawPath(rim, shape);
        }
        else if (fill != Color.Transparent)
        {
            using var background = new SolidBrush(fill);
            graphics.FillPath(background, shape);
        }
        if (!Theme.HighContrast && Enabled && Tone != ButtonTone.Swatch && (hoverAmount > 0 || down))
        {
            using var highlight = new SolidBrush(Color.FromArgb(down ? 23 : (int)Math.Round(13 * hoverAmount), Color.White));
            graphics.FillPath(highlight, shape);
        }
        if (FormField && !Theme.HighContrast)
        {
            using var edge = new Pen(Theme.FieldEdge);
            graphics.DrawPath(edge, shape);
        }
        if (Focused && ShowFocusCues || Tone == ButtonTone.Swatch && hover)
        {
            using var focus = new Pen(Theme.Gold, Math.Max(1, Dpi(2)));
            graphics.DrawPath(focus, shape);
        }
        if (Selected && Tone is not (ButtonTone.Surface or ButtonTone.Home))
        {
            using var indicator = new Pen(Theme.Pick(AmberTheme.SelectionGold, SystemColors.HighlightText), Dpi(2))
            {
                StartCap = LineCap.Round, EndCap = LineCap.Round
            };
            graphics.DrawLine(indicator, Dpi(3), Dpi(6), Dpi(3), Height - Dpi(7));
        }
        graphics.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        using var textBrush = new SolidBrush(ink);
        using var formatting = new StringFormat
        {
            Alignment = StringAlignment.Center,
            LineAlignment = StringAlignment.Center,
            FormatFlags = StringFormatFlags.NoWrap,
            Trimming = StringTrimming.EllipsisCharacter
        };
        var left = Padding.Left;
        if (Glyph != FluentIcon.None)
        {
            var iconSize = Dpi(22);
            var iconX = Text.Length == 0 ? (Width - iconSize) / 2 : left;
            if (Tone == ButtonTone.Avatar)
            {
                var diameter = Dpi(AmberTheme.AvatarSize);
                using var avatar = new SolidBrush(Theme.AvatarFill);
                using var avatarInk = new SolidBrush(Theme.HighContrast ? SystemColors.HighlightText : AmberTheme.Espresso);
                if (MonogramOnly)
                {
                    iconX = (Width - diameter) / 2;
                }
                graphics.FillEllipse(avatar, iconX, (Height - diameter) / 2, diameter, diameter);
                var initial = Text.Trim().Length == 0 ? "N" : System.Globalization.StringInfo.GetNextTextElement(Text.Trim());
                graphics.DrawString(initial.ToUpperInvariant(), Theme.Sans, avatarInk,
                    new RectangleF(iconX, 0, diameter, Height), formatting);
                iconSize = diameter;
            }
            else
            {
                var drawing = Dpi(Tone == ButtonTone.Home ? AmberTheme.HomeIconSize : IconSize);
                if (!NavigationIcons.Draw(graphics, Glyph,
                    new RectangleF(iconX + (iconSize - drawing) / 2f, (Height - drawing) / 2f, drawing, drawing),
                    ink))
                    graphics.DrawString(((char)Glyph).ToString(), Theme.Icon, textBrush,
                        new RectangleF(iconX, 0, iconSize, Height), formatting);
            }
            left += iconSize + Dpi(8);
        }
        var trail = TrailingGlyph == FluentIcon.None ? 0 : Dpi(16);
        if (trail > 0)
            NavigationIcons.Draw(graphics, TrailingGlyph,
                new RectangleF(Width - trail - Dpi(9), (Height - trail) / 2f, trail, trail), Theme.Muted);
        if (Text.Length == 0 || MonogramOnly) return;
        formatting.Alignment = Glyph == FluentIcon.None && TextAlign == ContentAlignment.MiddleCenter
            ? StringAlignment.Center : StringAlignment.Near;
        var textWidth = Math.Max(1, Width - left - Padding.Right - trail);
        if (WrapTitle && Width < Dpi(190)) formatting.FormatFlags = StringFormatFlags.LineLimit;
        DrawLabel(graphics, textBrush,
            new RectangleF(left, 0, textWidth, Subtitle.Length > 0 ? Height * 0.61f : Height), formatting);
        if (Subtitle.Length > 0)
        {
            using var secondary = new SolidBrush(Theme.Muted);
            graphics.DrawString(Subtitle, Theme.Small, secondary,
                new RectangleF(left, Height * 0.53f, textWidth, Height * 0.42f), formatting);
        }
    }

    protected virtual void DrawLabel(Graphics graphics, Brush ink, RectangleF bounds, StringFormat formatting) =>
        graphics.DrawString(Text, Font, ink, bounds, formatting);

    private int Dpi(int value) => (int)Math.Round(value * DeviceDpi / 96.0);
}

internal class RoundedSurface : Panel
{
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal Func<Color> Fill { get; init; } = () => Theme.Control;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int Radius { get; init; } = Theme.SurfaceRadius;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int BottomRightRadius { get; init; }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool Stroke { get; init; }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool FocusStroke { get; init; }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal Func<Color> StrokeColor { get; init; } = () => Theme.Edge;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool ComposerFinish { get; init; }

    public RoundedSurface()
    {
        DoubleBuffered = true;
        ResizeRedraw = true;
        this.WithColors(() => Theme.Control);
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        Theme.PaintBehind(this, e.Graphics);
        if (Width <= 4 || Height <= 4) return;
        var radius = Math.Min(Math.Min(Width - 3, Height - 3) / 2f, Radius * DeviceDpi / 96f);
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        var bounds = new RectangleF(1, 1, Width - 3, Height - 3);
        using var shape = AmberTheme.Rounded(bounds, radius,
            BottomRightRadius == 0 ? null : LogicalToDeviceUnits(BottomRightRadius));
        if (ComposerFinish && !Theme.HighContrast)
        {
            var depth = LogicalToDeviceUnits(5);
            for (var spread = depth; spread > 0; spread--)
            {
                var shadow = RectangleF.Inflate(bounds, spread / 2f, spread / 2f);
                shadow.Offset(0, depth / 2f);
                using var silhouette = AmberTheme.Rounded(shadow, radius + spread / 2f);
                using var shade = new SolidBrush(Color.FromArgb(6, Color.Black));
                e.Graphics.FillPath(shade, silhouette);
            }
        }
        using var fill = new SolidBrush(Theme.Pick(Fill(), SystemColors.Control));
        e.Graphics.FillPath(fill, shape);
        if (Stroke)
        {
            var focused = FocusStroke && ContainsFocus;
            using var pen = new Pen(focused ? Theme.Gold : Theme.Pick(StrokeColor(), SystemColors.WindowText),
                focused ? Math.Max(1, LogicalToDeviceUnits(2)) : 1);
            e.Graphics.DrawPath(pen, shape);
        }
        if (ComposerFinish && !Theme.HighContrast)
        {
            using var sheen = new Pen(Color.FromArgb(8, Color.White));
            e.Graphics.DrawLine(sheen, bounds.Left + radius, bounds.Top + 1, bounds.Right - radius, bounds.Top + 1);
        }
    }
}
