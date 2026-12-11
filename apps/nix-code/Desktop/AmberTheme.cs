using System.Drawing.Drawing2D;
using System.Globalization;
using System.Text.Json;

namespace NixCode;

internal static class AmberTheme
{
    private static readonly JsonDocument Tokens = ReadTokens();
    private static readonly JsonElement Palette = Tokens.RootElement.GetProperty("palette");
    private static readonly JsonElement Geometry = Tokens.RootElement.GetProperty("geometry");

    internal static readonly Color Espresso = ColorToken("espresso");
    internal static readonly Color Cocoa = ColorToken("cocoa");
    internal static readonly Color Amber = ColorToken("amber");
    internal static readonly Color Vanilla = ColorToken("vanilla");
    internal static readonly Color Surface = ColorToken("surface");
    internal static readonly Color Text = ColorToken("text");
    internal static readonly Color Muted = ColorToken("muted");
    internal static readonly Color Glass = ColorToken("flyout");
    private static readonly Color[] Sidebar = Gradient("sidebarGradient");
    internal static readonly Color HomeLight = Gradient("homeGradient")[0];
    internal static readonly Color HomeDark = Gradient("homeGradient")[1];

    internal static readonly Color Composer = Composite(ColorToken("composer"), Espresso);
    internal static readonly Color ComposerEdge = Composite(Color.FromArgb(32, 216, 173, 119), Composer);
    internal static readonly Color GlassEdge = Color.FromArgb(37, 202, 161, 111);
    internal static readonly Color SelectionGold = Color.FromArgb(233, 193, 127);
    internal static readonly Color BrandGold = Color.FromArgb(255, 230, 182);
    internal static readonly Color HomeInk = Color.FromArgb(255, 227, 173);
    internal static readonly Color TitleSurface = Color.FromArgb(57, 46, 38);
    internal static readonly Color SendInk = Color.FromArgb(58, 42, 24);
    internal static readonly Color Avatar = Color.FromArgb(163, 133, 85);
    internal static readonly Color UserMessage = Color.FromArgb(73, 60, 49);
    internal static readonly Color TitleInk = Color.FromArgb(198, 182, 166);

    internal static readonly int RailWidth = Number("rail");
    internal static readonly int SidebarWidth = Number("sidebar");
    internal static readonly int IconGrid = Number("iconGrid");
    internal static readonly int HomeRadius = Number("homeRadius");
    internal static readonly int FlyoutRadius = Number("flyoutRadius");
    internal static readonly int ComposerRadius = Number("composerRadius");
    internal const int TitleHeight = 42;
    internal const int BrandHeight = 72;
    internal const int HomeSize = 42;
    internal const int AvatarSize = 34;
    internal const int IconSize = 19;
    internal const int HomeIconSize = 25;
    internal const int CaptionIconSize = 16;
    internal const int SendRadius = 11;
    internal const int ComposerWidth = 840;
    internal const int ComposerGap = 24;
    internal const int ComposerFooter = 25;
    internal const int MenuWidth = 245;
    internal const int MenuInset = 6;
    internal const int MenuItemRadius = 6;
    internal const int RowHeight = 38;
    internal const int HoverMilliseconds = 130;
    internal const int PanelMilliseconds = 150;

    internal static Color Composite(Color overlay, Color background) => Mix(background, overlay, overlay.A / 255f);

    internal static Color Mix(Color from, Color to, float progress) => Color.FromArgb(
        (int)MathF.Round(from.R + (to.R - from.R) * progress),
        (int)MathF.Round(from.G + (to.G - from.G) * progress),
        (int)MathF.Round(from.B + (to.B - from.B) * progress));

    internal static void PaintSidebar(Control control, Graphics graphics, Rectangle bounds)
    {
        AmberSurfacePanel? root = null;
        for (Control? parent = control; parent is not null; parent = parent.Parent)
            if (parent is AmberSurfacePanel { IsSidebarRoot: true } surface) root = surface;
        if (root is null || Theme.HighContrast || root.Height < 2)
        {
            using var fill = new SolidBrush(Theme.Panel);
            graphics.FillRectangle(fill, bounds);
            return;
        }

        var offset = Point.Empty;
        for (var item = control; item != root; item = item.Parent!)
            offset.Offset(item.Left, item.Top);
        var area = new Rectangle(-offset.X - 1, -offset.Y - 1, root.Width + 2, root.Height + 2);
        using var brush = new LinearGradientBrush(area, Sidebar[0], Sidebar[2], 80f)
        {
            InterpolationColors = new ColorBlend
            {
                Colors = [Sidebar[0], Sidebar[1], Sidebar[2]],
                Positions = [0, .48f, 1]
            },
            WrapMode = WrapMode.TileFlipXY
        };
        graphics.FillRectangle(brush, bounds);
    }

    internal static bool IsOnSidebar(Control control)
    {
        for (Control? parent = control.Parent; parent is not null; parent = parent.Parent)
        {
            if (parent is RoundedSurface) return false;
            if (parent is AmberSurfacePanel { IsSidebarRoot: true }) return true;
        }
        return false;
    }

    private static JsonDocument ReadTokens()
    {
        using var stream = typeof(AmberTheme).Assembly.GetManifestResourceStream("Amber.design-tokens.json")
            ?? throw new InvalidOperationException("Tokens Amber ausentes.");
        return JsonDocument.Parse(stream);
    }

    private static int Number(string name) => Geometry.GetProperty(name).GetInt32();
    private static Color ColorToken(string name) => Parse(Palette.GetProperty(name));
    private static Color[] Gradient(string name) => Palette.GetProperty(name).EnumerateArray().Select(Parse).ToArray();

    private static Color Parse(JsonElement value)
    {
        var hex = value.GetString()!;
        if (hex.Length == 7) return ColorTranslator.FromHtml(hex);
        var rgba = uint.Parse(hex.AsSpan(1), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
        return Color.FromArgb((byte)rgba, (byte)(rgba >> 24), (byte)(rgba >> 16), (byte)(rgba >> 8));
    }
}

internal sealed class AmberSurfacePanel : Panel
{
    internal readonly bool IsSidebarRoot;

    public AmberSurfacePanel(bool isSidebarRoot = false)
    {
        IsSidebarRoot = isSidebarRoot;
        ResizeRedraw = true;
    }

    protected override void OnPaintBackground(PaintEventArgs e) =>
        AmberTheme.PaintSidebar(this, e.Graphics, e.ClipRectangle);
}

internal sealed class AmberSurfaceFlowPanel : FlowLayoutPanel
{
    protected override void OnPaintBackground(PaintEventArgs e) =>
        AmberTheme.PaintSidebar(this, e.Graphics, e.ClipRectangle);
}

internal sealed class AmberBrand : Label
{
    protected override void OnPaint(PaintEventArgs e)
    {
        if (Width < 2 || Height < 2) return;
        AmberTheme.PaintSidebar(this, e.Graphics, ClientRectangle);
        const TextFormatFlags flags = TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
        var primary = Theme.Brand;
        var name = TextRenderer.MeasureText(e.Graphics, "NIX", primary, Size.Empty, flags);
        var suffix = TextRenderer.MeasureText(e.Graphics, "Code", Theme.Sans, Size.Empty, flags);
        var gap = LogicalToDeviceUnits(6);
        var stack = name.Width + gap + suffix.Width > Width;
        var y = (Height - name.Height - (stack ? suffix.Height : 0)) / 2;
        TextRenderer.DrawText(e.Graphics, "NIX", primary, new Point(0, y), Theme.HighContrast ? Theme.Ink : AmberTheme.BrandGold, flags);
        TextRenderer.DrawText(e.Graphics, "Code", Theme.Sans,
            new Point(stack ? 0 : name.Width + gap, stack ? y + name.Height : y + (name.Height - suffix.Height) / 2),
            Theme.Muted, flags);
    }
}
