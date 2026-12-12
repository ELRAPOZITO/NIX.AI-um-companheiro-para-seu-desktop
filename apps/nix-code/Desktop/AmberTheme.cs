using System.Drawing.Drawing2D;
using System.Globalization;
using System.Text.Json;

namespace NixCode;

internal static class AmberTheme
{
    private static readonly JsonDocument Tokens = ReadTokens();
    private static readonly JsonElement Palette = Tokens.RootElement.GetProperty("palette");
    private static readonly JsonElement AiPalette = Tokens.RootElement.GetProperty("aiPalette");
    private static readonly JsonElement Geometry = Tokens.RootElement.GetProperty("geometry");

    private readonly record struct ModeColor(Color Amber, Color Ai)
    {
        public Color Current => Color.FromArgb(Amber.A, Mix(Amber, Ai, AiAmount));
    }

    private static readonly ModeColor EspressoColor = ColorToken("espresso");
    private static readonly ModeColor CocoaColor = ColorToken("cocoa");
    private static readonly ModeColor AmberColor = ColorToken("amber");
    private static readonly ModeColor VanillaColor = ColorToken("vanilla");
    private static readonly ModeColor SurfaceColor = ColorToken("surface");
    private static readonly ModeColor TextColor = ColorToken("text");
    private static readonly ModeColor MutedColor = ColorToken("muted");
    private static readonly ModeColor GlassColor = ColorToken("flyout");
    private static readonly ModeColor ComposerTintColor = ColorToken("composer");
    private static readonly ModeColor ContentTintColor = ColorToken("contentTint", Color.FromArgb(184, 29, 25, 22));
    private static readonly ModeColor ComposerRimColor = ColorToken("composerEdge", Color.FromArgb(32, 216, 173, 119));
    private static readonly ModeColor GlassEdgeColor = ColorToken("glassEdge", Color.FromArgb(37, 202, 161, 111));
    private static readonly ModeColor SelectionGoldColor = ColorToken("selection", Color.FromArgb(233, 193, 127));
    private static readonly ModeColor BrandGoldColor = ColorToken("brand", Color.FromArgb(255, 230, 182));
    private static readonly ModeColor HomeInkColor = ColorToken("homeInk", Color.FromArgb(255, 227, 173));
    private static readonly ModeColor TitleSurfaceColor = ColorToken("titleSurface", Color.FromArgb(57, 46, 38));
    private static readonly ModeColor SendInkColor = ColorToken("sendInk", Color.FromArgb(58, 42, 24));
    private static readonly ModeColor AvatarColor = ColorToken("avatar", Color.FromArgb(163, 133, 85));
    private static readonly ModeColor UserMessageColor = ColorToken("userMessage", Color.FromArgb(73, 60, 49));
    private static readonly ModeColor TitleInkColor = ColorToken("titleInk", Color.FromArgb(198, 182, 166));
    private static readonly ModeColor ScrollThumbColor = ColorToken("scrollThumb", Color.FromArgb(106, 89, 71));
    private static readonly ModeColor[] SidebarStops = Gradient("sidebarGradient");
    private static readonly ModeColor[] HomeStops = Gradient("homeGradient");
    private static readonly Color[] AmberSidebar = SidebarStops.Select(stop => stop.Amber).ToArray();
    private static readonly Color[] AiSidebar = SidebarStops.Select(stop => stop.Ai).ToArray();
    private static readonly Color[] AmberContent = AmberSidebar.Select(color => Composite(ContentTintColor.Amber, color)).ToArray();
    private static readonly Color[] AiContent = AiSidebar.Select(color => Composite(ContentTintColor.Ai, color)).ToArray();
    private static readonly Color[] Sidebar = (Color[])AmberSidebar.Clone();
    private static readonly Color[] ContentGradient = (Color[])AmberContent.Clone();

    internal static float AiAmount { get; private set; }
    internal static Color Espresso => EspressoColor.Current;
    internal static Color Cocoa => CocoaColor.Current;
    internal static Color Amber => AmberColor.Current;
    internal static Color Vanilla => VanillaColor.Current;
    internal static Color Surface => SurfaceColor.Current;
    internal static Color Text => TextColor.Current;
    internal static Color Muted => MutedColor.Current;
    internal static Color Glass => GlassColor.Current;
    internal static Color GlassEdge => GlassEdgeColor.Current;
    internal static Color SelectionGold => SelectionGoldColor.Current;
    internal static Color BrandGold => BrandGoldColor.Current;
    internal static Color HomeInk => HomeInkColor.Current;
    internal static Color TitleSurface => TitleSurfaceColor.Current;
    internal static Color SendInk => SendInkColor.Current;
    internal static Color Avatar => AvatarColor.Current;
    internal static Color UserMessage => UserMessageColor.Current;
    internal static Color TitleInk => TitleInkColor.Current;
    internal static Color ScrollThumb => ScrollThumbColor.Current;
    internal static Color HomeLight => HomeStops[0].Current;
    internal static Color HomeDark => HomeStops[1].Current;
    internal static Color Conversation => Composite(ContentTintColor.Current, Cocoa);
    internal static Color Composer => Composite(ComposerTintColor.Current, Conversation);
    internal static Color ComposerEdge => Composite(ComposerRimColor.Current, Composer);

    internal static Color ConversationInk(bool ai) => ai ? TextColor.Ai : TextColor.Amber;
    internal static Color ConversationMuted(bool ai) => ai ? MutedColor.Ai : MutedColor.Amber;
    internal static Color ConversationAccent(bool ai) => ai ? AmberColor.Ai : AmberColor.Amber;
    internal static Color ConversationCodeFill(bool ai) => ai ? CocoaColor.Ai : CocoaColor.Amber;

    internal static void SetModePalette(float amount)
    {
        if (AiAmount == amount) return;
        AiAmount = amount;
        for (var index = 0; index < SidebarStops.Length; index++)
        {
            Sidebar[index] = Mix(AmberSidebar[index], AiSidebar[index], amount);
            ContentGradient[index] = Mix(AmberContent[index], AiContent[index], amount);
        }
    }

    internal static readonly int RailWidth = Number("rail");
    internal static readonly int SidebarWidth = Number("sidebar");
    internal static readonly int IconGrid = Number("iconGrid");
    internal static readonly int HomeRadius = Number("homeRadius");
    internal static readonly int FlyoutRadius = Number("flyoutRadius");
    internal static readonly int ComposerRadius = Number("composerRadius");
    internal const int TitleHeight = 36;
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
    internal const int ComposerHeight = 107;
    internal const int CompactComposerHeight = 106;
    internal const int CompactComposerFooter = 12;
    internal const int ComposerInputHeight = 38;
    internal const int ComposerActionSize = 34;
    internal const int CompactRailWidth = 44;
    internal const int DockedBreakpoint = 660;
    internal const int WideBreakpoint = 900;
    internal const int IntermediateSidebarWidth = 200;
    internal const int OverlaySidebarWidth = 244;
    internal const int MenuWidth = 245;
    internal const int MenuInset = 6;
    internal const int MenuItemRadius = 6;
    internal const int MenuRowHeight = 36;
    internal const int MenuGap = 6;
    internal const int SubmenuGap = 3;
    internal const int RowHeight = 38;
    internal const int HoverMilliseconds = 120;
    internal const int PanelMilliseconds = 180;

    internal static Color Composite(Color overlay, Color background) => Mix(background, overlay, overlay.A / 255f);

    internal static Color Mix(Color from, Color to, float progress) => Color.FromArgb(
        (int)MathF.Round(from.R + (to.R - from.R) * progress),
        (int)MathF.Round(from.G + (to.G - from.G) * progress),
        (int)MathF.Round(from.B + (to.B - from.B) * progress));

    internal static GraphicsPath Rounded(RectangleF bounds, float radius, float? bottomRightRadius = null)
    {
        var path = new GraphicsPath(FillMode.Winding);
        var diameter = Math.Min(radius * 2, Math.Min(bounds.Width, bounds.Height));
        if (diameter <= 0)
        {
            path.AddRectangle(bounds);
            return path;
        }
        var trailing = Math.Clamp((bottomRightRadius ?? radius) * 2, 0, diameter);
        path.AddArc(bounds.Left, bounds.Top, diameter, diameter, 180, 90);
        path.AddArc(bounds.Right - diameter, bounds.Top, diameter, diameter, 270, 90);
        if (trailing > 0)
            path.AddArc(bounds.Right - trailing, bounds.Bottom - trailing, trailing, trailing, 0, 90);
        else path.AddLine(bounds.Right, bounds.Bottom, bounds.Right, bounds.Bottom);
        path.AddArc(bounds.Left, bounds.Bottom - diameter, diameter, diameter, 90, 90);
        path.CloseFigure();
        return path;
    }

    internal static void PaintSidebar(Control control, Graphics graphics, Rectangle bounds)
    {
        AmberSurfacePanel? root = null;
        for (Control? parent = control; parent is not null; parent = parent.Parent)
            if (parent is AmberSurfacePanel { IsSidebarRoot: true } surface) { root = surface; break; }
        if (root is null || Theme.HighContrast || root.Height < 2 || root.IsGlass)
        {
            using var fill = new SolidBrush(root?.IsGlass == true ? Theme.PopupSurface : Theme.Panel);
            graphics.FillRectangle(fill, bounds);
            return;
        }

        var offset = Point.Empty;
        for (var item = control; item != root; item = item.Parent!)
            offset.Offset(item.Left, item.Top);
        var form = control.FindForm();
        var origin = form is not null && root.IsHandleCreated
            ? form.PointToClient(root.PointToScreen(Point.Empty)) : root.Location;
        var area = new Rectangle(-origin.X - offset.X, -origin.Y - offset.Y,
            form?.ClientSize.Width ?? root.Width, form?.ClientSize.Height ?? root.Height);
        PaintRoot(form as MainWindow, graphics, bounds, area, Sidebar);
    }

    internal static void PaintRoot(MainWindow window, Graphics graphics, Rectangle bounds, Rectangle area)
        => PaintRoot(window, graphics, bounds, area, Sidebar);

    internal static void PaintChrome(Control control, Graphics graphics, Rectangle bounds)
    {
        if (Theme.HighContrast || control.FindForm() is not MainWindow window || !control.IsHandleCreated)
        {
            using var fill = new SolidBrush(Theme.TitleSurface);
            graphics.FillRectangle(fill, bounds);
            return;
        }
        var origin = window.PointToClient(control.PointToScreen(Point.Empty));
        PaintRoot(window, graphics, bounds, new Rectangle(-origin.X, -origin.Y, window.ClientSize.Width, window.ClientSize.Height));
    }

    internal static void PaintContent(Control control, Graphics graphics, Rectangle bounds)
    {
        if (Theme.HighContrast || control.FindForm() is not { } form || !control.IsHandleCreated)
        {
            using var plain = new SolidBrush(Theme.Canvas);
            graphics.FillRectangle(plain, bounds);
            return;
        }
        var origin = form.PointToClient(control.PointToScreen(Point.Empty));
        var area = new Rectangle(-origin.X, -origin.Y, form.ClientSize.Width, form.ClientSize.Height);
        PaintRoot(form as MainWindow, graphics, bounds, area, ContentGradient);
        if (form is MainWindow window && window.ConversationBackdropBounds(control) is { IsEmpty: false } conversation)
        {
            conversation.Offset(-origin.X, -origin.Y);
            PaintConversationJoin(control, graphics, bounds, conversation);
        }
    }

    private static void PaintConversationJoin(Control control, Graphics graphics, Rectangle bounds, Rectangle panel)
    {
        var top = panel with { Height = Math.Min(panel.Height, control.LogicalToDeviceUnits(88)) };
        var side = panel with { Width = Math.Min(panel.Width, control.LogicalToDeviceUnits(26)) };
        PaintEdgeFade(graphics, bounds, top, 96, LinearGradientMode.Vertical);
        PaintEdgeFade(graphics, bounds, side, 40, LinearGradientMode.Horizontal);
    }

    private static void PaintEdgeFade(Graphics graphics, Rectangle bounds, Rectangle transition, int opacity, LinearGradientMode direction)
    {
        var visible = Rectangle.Intersect(bounds, transition);
        if (visible.Width <= 0 || visible.Height <= 0) return;
        using var tint = new LinearGradientBrush(transition, Color.FromArgb(opacity, Sidebar[0]),
            Color.FromArgb(0, Sidebar[0]), direction);
        graphics.FillRectangle(tint, visible);
    }

    private static void PaintRoot(MainWindow? window, Graphics graphics, Rectangle bounds, Rectangle area, Color[] stops)
    {
        if (bounds.Width <= 0 || bounds.Height <= 0) return;
        if (area.Width < 2 || area.Height < 2)
        {
            // Na minimização, o cliente pode perder o tamanho antes dos controles filhos.
            using var fill = new SolidBrush(stops[2]);
            graphics.FillRectangle(fill, bounds);
            return;
        }

        if (window is null || (long)area.Width * area.Height > 4194304 || !area.Contains(bounds))
        {
            PaintRootDirect(graphics, bounds, area, stops);
            return;
        }

        window.Gradients.Paint(graphics, bounds, area, stops, window.InLiveResize);
    }

    internal sealed class GradientCache : IDisposable
    {
        private readonly GradientLayer amberSidebar = new();
        private readonly GradientLayer aiSidebar = new();
        private readonly GradientLayer amberContent = new();
        private readonly GradientLayer aiContent = new();

        internal void Paint(Graphics graphics, Rectangle bounds, Rectangle area, Color[] stops, bool sizing)
        {
            var sidebar = ReferenceEquals(stops, Sidebar);
            var amber = sidebar ? amberSidebar : amberContent;
            var ai = sidebar ? aiSidebar : aiContent;
            var amberStops = sidebar ? AmberSidebar : AmberContent;
            var aiStops = sidebar ? AiSidebar : AiContent;

            if (AiAmount == 0)
                amber.Paint(graphics, bounds, area, amberStops, sizing);
            else if (AiAmount == 1)
                ai.Paint(graphics, bounds, area, aiStops, sizing);
            else
            {
                // Os dois degradês compartilham a geometria. Mistura as cópias opacas já renderizadas
                // para evitar alocar bitmaps do tamanho da janela a cada quadro da transição.
                amber.Ensure(area.Size, amberStops, sizing);
                ai.Ensure(area.Size, aiStops, sizing);
                var origin = new Point(bounds.X - area.X, bounds.Y - area.Y);
                var alpha = (byte)MathF.Round(AiAmount * 255);
                if (amber.Size != area.Size || ai.Size != area.Size ||
                    !amber.Draw(graphics, bounds, origin) || !ai.Draw(graphics, bounds, origin, alpha))
                    PaintRootDirect(graphics, bounds, area, stops);
            }
        }

        public void Dispose()
        {
            amberSidebar.Dispose();
            aiSidebar.Dispose();
            amberContent.Dispose();
            aiContent.Dispose();
        }

        private sealed class GradientLayer : IDisposable
        {
            private Bitmap? cache;
            private OpaqueGradientBlit? blit;

            internal Size Size => cache?.Size ?? Size.Empty;

            internal void Ensure(Size size, Color[] stops, bool sizing)
            {
                if (cache is not null && (sizing || cache.Size == size)) return;

                var next = new Bitmap(size.Width, size.Height, System.Drawing.Imaging.PixelFormat.Format32bppRgb);
                try
                {
                    using var target = Graphics.FromImage(next);
                    var full = new Rectangle(Point.Empty, size);
                    PaintRootDirect(target, full, full, stops);
                }
                catch
                {
                    next.Dispose();
                    throw;
                }

                Dispose();
                cache = next;
                blit = OpaqueGradientBlit.Create(next);
            }

            internal bool Draw(Graphics graphics, Rectangle bounds, Point origin, byte alpha = 255) =>
                blit?.Draw(graphics, bounds, origin, alpha) == true;

            internal void Paint(Graphics graphics, Rectangle bounds, Rectangle area, Color[] stops, bool sizing)
            {
                Ensure(area.Size, stops, sizing);
                var bitmap = cache!;
                if (bitmap.Size == area.Size && Draw(graphics, bounds, new Point(bounds.X - area.X, bounds.Y - area.Y)))
                    return;

                // Durante o arraste, usa o degradê nas mesmas coordenadas relativas.
                var scaleX = (float)bitmap.Width / area.Width;
                var scaleY = (float)bitmap.Height / area.Height;
                var source = new RectangleF((bounds.X - area.X) * scaleX, (bounds.Y - area.Y) * scaleY,
                    bounds.Width * scaleX, bounds.Height * scaleY);
                var state = graphics.Save();
                try
                {
                    graphics.CompositingMode = CompositingMode.SourceCopy;
                    graphics.InterpolationMode = InterpolationMode.NearestNeighbor;
                    graphics.PixelOffsetMode = PixelOffsetMode.Half;
                    graphics.DrawImage(bitmap, bounds, source, GraphicsUnit.Pixel);
                }
                finally { graphics.Restore(state); }
            }

            public void Dispose()
            {
                blit?.Dispose();
                cache?.Dispose();
            }
        }
    }

    private static void PaintRootDirect(Graphics graphics, Rectangle bounds, Rectangle area, Color[] stops)
    {
        if (area.Width < 2 || area.Height < 2) return;
        using var path = new GraphicsPath();
        path.AddEllipse(area.Left - area.Width, area.Top - area.Height, area.Width * 2.5f, area.Height * 2.5f);
        using var brush = new PathGradientBrush(path)
        {
            CenterPoint = area.Location,
            InterpolationColors = new ColorBlend
            {
                Colors = [stops[2], stops[1], stops[0]],
                Positions = [0, .48f, 1]
            }
        };
        using var baseColor = new SolidBrush(stops[2]);
        graphics.FillRectangle(baseColor, bounds);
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
    private static ModeColor ColorToken(string name, Color? amber = null) =>
        new(amber ?? Parse(Palette.GetProperty(name)), Parse(AiPalette.GetProperty(name)));

    private static ModeColor[] Gradient(string name) =>
        Palette.GetProperty(name).EnumerateArray().Zip(AiPalette.GetProperty(name).EnumerateArray(),
            (amber, ai) => new ModeColor(Parse(amber), Parse(ai))).ToArray();

    private static Color Parse(JsonElement value)
    {
        var hex = value.GetString()!;
        if (hex.Length == 7) return ColorTranslator.FromHtml(hex);
        var rgba = uint.Parse(hex.AsSpan(1), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
        return Color.FromArgb((byte)rgba, (byte)(rgba >> 24), (byte)(rgba >> 16), (byte)(rgba >> 8));
    }
}

internal class AmberContentPanel : Panel
{
    public AmberContentPanel()
    {
        this.WithColors(() => Theme.Canvas);
        ResizeRedraw = true;
        DoubleBuffered = true;
    }

    protected override void OnPaintBackground(PaintEventArgs e) => AmberTheme.PaintContent(this, e.Graphics, e.ClipRectangle);
}

internal sealed class AmberSurfacePanel : Panel
{
    internal readonly bool IsSidebarRoot;
    internal bool IsGlass;

    public AmberSurfacePanel(bool isSidebarRoot = false)
    {
        IsSidebarRoot = isSidebarRoot;
        ResizeRedraw = true;
        SetStyle(ControlStyles.AllPaintingInWmPaint, true);
    }

    protected override void OnPaintBackground(PaintEventArgs e) =>
        AmberTheme.PaintSidebar(this, e.Graphics, e.ClipRectangle);
}

internal sealed class AmberSurfaceFlowPanel : FlowLayoutPanel
{
    protected override void OnPaintBackground(PaintEventArgs e) =>
        AmberTheme.PaintSidebar(this, e.Graphics, e.ClipRectangle);
}
