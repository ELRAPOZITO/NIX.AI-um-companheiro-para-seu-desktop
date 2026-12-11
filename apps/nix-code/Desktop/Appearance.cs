using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;

namespace NixCode;

internal enum FluentIcon
{
    None, Menu = 0xE700, Add = 0xE710, Find = 0xE721, Folder = 0xE8B7, Pin = 0xE718, History = 0xE81C,
    Settings = 0xE713, Person = 0xE77B, Attach = 0xE723, Send = 0xE724, Stop = 0xE71A, File = 0xE8A5,
    Terminal = 0xE756, Task = 0xE9D5, Shield = 0xEA18, Options = 0xE712, Remove = 0xE711,
    Down = 0xE70D, Back = 0xE72B, Forward = 0xE72A, Globe = 0xE774, Refresh = 0xE72C,
    SendFill = 0xE725, Save = 0xE74E, Undo = 0xE7A7, Favorite = 0xE734, Info = 0xE946, Code = 0xE943
}

internal enum ButtonTone { Quiet, Surface, Primary, Avatar }

internal static class Theme
{
    public static readonly bool HighContrast = SystemInformation.HighContrast;
    public static readonly Color Canvas = Pick("#29231F", SystemColors.Window);
    public static readonly Color Panel = Pick("#221D1A", SystemColors.Control);
    public static readonly Color Control = Pick("#39312B", SystemColors.Control);
    public static readonly Color Hover = Pick("#443930", SystemColors.Highlight);
    public static readonly Color Pressed = Pick("#4F4137", SystemColors.Highlight);
    public static readonly Color Edge = Pick("#57483E", SystemColors.ControlDark);
    public static readonly Color Ink = Pick("#F6EFE4", SystemColors.WindowText);
    public static readonly Color Muted = Pick("#C7B8A8", SystemColors.WindowText);
    public static readonly Color Gold = Pick("#EFD39A", SystemColors.Highlight);
    public static readonly Color Error = Pick("#FFB2A3", SystemColors.WindowText);
    public static readonly Color Online = Pick("#97D3FF", SystemColors.WindowText);
    public static readonly Color Execution = Pick("#8DE8A7", SystemColors.WindowText);
    public const int ControlRadius = 7;
    public const int SurfaceRadius = 16;
    private static readonly string FontName = Family("Segoe UI Variable Text", "Segoe UI");
    private static readonly string IconName = Family("Segoe Fluent Icons", "Segoe MDL2 Assets");
    public static readonly Font Sans = new(FontName, 10);
    public static readonly Font Semibold = new(FontName, 10, FontStyle.Bold);
    public static readonly Font Subtitle = new(FontName, 13, FontStyle.Bold);
    public static readonly Font Input = new(FontName, 11);
    public static readonly Font Small = new(FontName, 9);
    public static readonly Font Icon = new(IconName, 13, FontStyle.Regular, GraphicsUnit.Point);
    public static readonly Font Code = new("Consolas", 10);

    private static string Family(string first, string fallback)
    {
        using var installed = new InstalledFontCollection();
        return installed.Families.Any(family => family.Name == first) ? first : fallback;
    }

    private static Color Pick(string hex, Color accessible) => HighContrast ? accessible : ColorTranslator.FromHtml(hex);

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

    public static Label Label(string text, bool muted = false) => new()
    {
        Text = text, AutoSize = true, ForeColor = muted ? Muted : Ink,
        Margin = new(0, 7, 8, 0), Font = Sans
    };

    public static TextBox Field(string placeholder = "") => new()
    {
        BorderStyle = BorderStyle.FixedSingle, BackColor = Control, ForeColor = Ink, PlaceholderText = placeholder,
        Font = Sans, Margin = new(0, 3, 6, 0)
    };

    public static RichTextBox TextPanel(bool code = false) => new()
    {
        Dock = DockStyle.Fill, BackColor = Canvas, ForeColor = Ink, Font = code ? Code : Sans,
        BorderStyle = BorderStyle.None, ReadOnly = true, WordWrap = !code,
        HideSelection = false, DetectUrls = false, ScrollBars = RichTextBoxScrollBars.Both
    };

    public static ContextMenuStrip Menu()
    {
        var menu = new ContextMenuStrip
        {
            BackColor = Control, ForeColor = Ink, Font = Sans, Padding = new(4),
            Renderer = new ToolStripProfessionalRenderer(new MenuColors()) { RoundedEdges = true }
        };
        // ToolStrip paints its client surface. Keep the opaque Fluent fallback
        // for its contents while requesting the system material for the popup.
        menu.Opening += (_, _) => DarkTitleBar.Apply(menu.Handle, transient: true);
        return menu;
    }

    public static ComboBox Combo(params string[] choices)
    {
        var box = new ComboBox
        {
            DropDownStyle = ComboBoxStyle.DropDownList, FlatStyle = FlatStyle.Flat,
            BackColor = Control, ForeColor = Ink, Font = Sans, Margin = new(0, 3, 6, 0)
        };
        box.Items.AddRange(choices);
        if (choices.Length > 0) box.SelectedIndex = 0;
        return box;
    }

    public static void Place(Panel parent, Control body, params Control[] rows)
    {
        parent.BackColor = Panel;
        parent.Controls.Add(body);
        foreach (var control in rows.Reverse()) parent.Controls.Add(control);
    }

    internal static Color SurfaceBehind(Control control)
    {
        for (var parent = control.Parent; parent is not null; parent = parent.Parent)
        {
            if (parent is RoundedSurface surface) return surface.Fill;
            if (parent.BackColor.A == byte.MaxValue) return parent.BackColor;
        }
        return Canvas;
    }

    internal sealed class MenuColors : ProfessionalColorTable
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

internal sealed class FluentButton : Button
{
    private bool hover;
    private bool down;
    private bool selected;
    private FluentIcon glyph;
    private ButtonTone tone;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal FluentIcon Glyph { get => glyph; set { glyph = value; Invalidate(); Parent?.PerformLayout(); } }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal ButtonTone Tone { get => tone; set { tone = value; Invalidate(); } }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool Selected { get => selected; set { selected = value; Invalidate(); } }

    public FluentButton()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.ResizeRedraw, true);
        SetStyle(ControlStyles.DoubleBuffer | ControlStyles.OptimizedDoubleBuffer, false);
        ForeColor = Theme.Ink;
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

    protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { hover = false; down = false; Invalidate(); base.OnMouseLeave(e); }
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
            graphics.Clear(Theme.SurfaceBehind(this));
            PaintButton(graphics);
        }
        e.Graphics.DrawImageUnscaled(pixels, Point.Empty);
    }

    private void PaintButton(Graphics graphics)
    {
        graphics.SmoothingMode = SmoothingMode.AntiAlias;
        var primary = Enabled && Tone == ButtonTone.Primary;
        var fill = primary ? Theme.Gold : Enabled && down ? Theme.Pressed : Enabled && hover ? Theme.Hover :
            Selected || Tone == ButtonTone.Surface ? Theme.Control : Color.Transparent;
        var ink = !Enabled ? (Theme.HighContrast ? SystemColors.GrayText : Color.FromArgb(160, Theme.Muted)) :
            primary ? (Theme.HighContrast ? SystemColors.HighlightText : Theme.Canvas) :
            Theme.HighContrast && (hover || down) ? SystemColors.HighlightText : ForeColor;
        var radius = primary && Text.Length == 0 ? (Height - 2) / 2f : Dpi(Theme.ControlRadius);
        using var shape = new GraphicsPath();
        shape.AddRoundedRectangle(new RectangleF(1, 1, Width - 3, Height - 3), new SizeF(radius, radius));
        if (fill != Color.Transparent)
        {
            using var background = new SolidBrush(fill);
            graphics.FillPath(background, shape);
        }
        if (Focused && ShowFocusCues)
        {
            using var focus = new Pen(Theme.Gold, Math.Max(1, Dpi(1)));
            graphics.DrawPath(focus, shape);
        }
        if (Selected)
        {
            using var indicator = new SolidBrush(Theme.Gold);
            graphics.FillRectangle(indicator, Dpi(3), Height / 2 - Dpi(7), Dpi(2), Dpi(14));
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
                using var avatar = new SolidBrush(Theme.Edge);
                graphics.FillEllipse(avatar, iconX, (Height - iconSize) / 2, iconSize, iconSize);
            }
            graphics.DrawString(((char)Glyph).ToString(), Theme.Icon, textBrush,
                new RectangleF(iconX, 0, iconSize, Height), formatting);
            left += iconSize + Dpi(6);
        }
        if (Text.Length == 0) return;
        formatting.Alignment = Glyph == FluentIcon.None && TextAlign == ContentAlignment.MiddleCenter
            ? StringAlignment.Center : StringAlignment.Near;
        graphics.DrawString(Text, Font, textBrush,
            new RectangleF(left, 0, Math.Max(1, Width - left - Padding.Right), Height), formatting);
    }

    private int Dpi(int value) => (int)Math.Round(value * DeviceDpi / 96.0);
}

internal class RoundedSurface : Panel
{
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal Color Fill { get; init; } = Theme.Control;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int Radius { get; init; } = Theme.SurfaceRadius;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool Stroke { get; init; }

    public RoundedSurface()
    {
        ResizeRedraw = true;
        BackColor = Theme.Control;
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        using var backdrop = new SolidBrush(Theme.SurfaceBehind(this));
        e.Graphics.FillRectangle(backdrop, ClientRectangle);
        if (Width <= 4 || Height <= 4) return;
        var radius = Math.Min(Math.Min(Width - 3, Height - 3) / 2f, Radius * DeviceDpi / 96f);
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        using var shape = new GraphicsPath();
        shape.AddRoundedRectangle(new RectangleF(1, 1, Width - 3, Height - 3), new SizeF(radius, radius));
        using var fill = new SolidBrush(Fill);
        e.Graphics.FillPath(fill, shape);
        if (Stroke)
        {
            using var pen = new Pen(Theme.Edge);
            e.Graphics.DrawPath(pen, shape);
        }
    }
}
