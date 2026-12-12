using System.Drawing.Drawing2D;
using System.Globalization;
using System.Xml.Linq;
using System.Windows.Media;
using Graphics = System.Drawing.Graphics;
using Pen = System.Drawing.Pen;
using SolidBrush = System.Drawing.SolidBrush;

namespace NixCode;

internal static class NavigationIcons
{
    private static readonly Dictionary<FluentIcon, string> Names = new()
    {
        [FluentIcon.Add] = "plus",
        [FluentIcon.Appearance] = "appearance",
        [FluentIcon.Attach] = "paperclip",
        [FluentIcon.Back] = "back",
        [FluentIcon.CaptionClose] = "close",
        [FluentIcon.CaptionMaximize] = "max",
        [FluentIcon.CaptionMinimize] = "min",
        [FluentIcon.CaptionRestore] = "restore",
        [FluentIcon.Chat] = "chat",
        [FluentIcon.Code] = "code",
        [FluentIcon.Compose] = "new-chat",
        [FluentIcon.Copy] = "copy",
        [FluentIcon.Cut] = "cut",
        [FluentIcon.Diagnostics] = "diagnostics",
        [FluentIcon.Diff] = "diff",
        [FluentIcon.Download] = "download",
        [FluentIcon.Down] = "down",
        [FluentIcon.Exit] = "logout",
        [FluentIcon.Favorite] = "favorite",
        [FluentIcon.File] = "file",
        [FluentIcon.Find] = "search",
        [FluentIcon.Folder] = "folder",
        [FluentIcon.Forward] = "forward",
        [FluentIcon.Globe] = "globe",
        [FluentIcon.History] = "archive",
        [FluentIcon.Home] = "home",
        [FluentIcon.Info] = "info",
        [FluentIcon.Menu] = "menu",
        [FluentIcon.Minus] = "min",
        [FluentIcon.Model] = "model",
        [FluentIcon.Options] = "more",
        [FluentIcon.Pane] = "panel",
        [FluentIcon.Paste] = "paste",
        [FluentIcon.Person] = "profile",
        [FluentIcon.Pin] = "pin",
        [FluentIcon.Projects] = "projects",
        [FluentIcon.Refresh] = "refresh",
        [FluentIcon.Redo] = "redo",
        [FluentIcon.Remove] = "close",
        [FluentIcon.Save] = "save",
        [FluentIcon.SelectAll] = "select-all",
        [FluentIcon.SendUp] = "send",
        [FluentIcon.Settings] = "settings",
        [FluentIcon.Shield] = "shield",
        [FluentIcon.Stop] = "stop",
        [FluentIcon.Task] = "tasks",
        [FluentIcon.Terminal] = "terminal",
        [FluentIcon.Undo] = "undo",
        [FluentIcon.Up] = "up"
    };

    private sealed record Shape(GraphicsPath Path, bool Fill, bool Stroke);
    private sealed record Icon(Shape[] Shapes, float StrokeWidth);
    private static readonly Dictionary<FluentIcon, Icon> Icons = new();

    public static bool Draw(Graphics graphics, FluentIcon glyph, RectangleF bounds, System.Drawing.Color ink)
    {
        if (!Names.TryGetValue(glyph, out var name)) return false;
        if (!Icons.TryGetValue(glyph, out var icon)) Icons[glyph] = icon = Load(name);
        var state = graphics.Save();
        try
        {
            graphics.TranslateTransform(bounds.X, bounds.Y);
            graphics.ScaleTransform(bounds.Width / AmberTheme.IconGrid, bounds.Height / AmberTheme.IconGrid);
            graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using var pen = new Pen(ink, icon.StrokeWidth) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round };
            using var fill = new SolidBrush(ink);
            foreach (var shape in icon.Shapes)
            {
                if (shape.Fill) graphics.FillPath(fill, shape.Path);
                if (shape.Stroke) graphics.DrawPath(pen, shape.Path);
            }
        }
        finally { graphics.Restore(state); }
        return true;
    }

    private static Icon Load(string name)
    {
        using var stream = typeof(NavigationIcons).Assembly.GetManifestResourceStream($"Amber.icons.{name}.svg")
            ?? throw new InvalidOperationException($"Ícone Amber ausente: {name}.");
        var svg = XElement.Load(stream);
        var shapes = svg.Elements().Select(element => new Shape(
            PathOf(element),
            Paints(element, svg, "fill"),
            Paints(element, svg, "stroke"))).ToArray();
        return new Icon(shapes, Number(svg, "stroke-width"));
    }

    // Os SVGs incorporados são monocromáticos. O parser de geometrias do Windows
    // resolve inclusive os arcos e curvas do SVG antes do desenho no WinForms.
    private static GraphicsPath PathOf(XElement element)
    {
        var path = new GraphicsPath(FillMode.Winding);
        switch (element.Name.LocalName)
        {
            case "path":
                var geometry = Geometry.Parse("F1 " + (string?)element.Attribute("d"));
                var figures = geometry.GetFlattenedPathGeometry(0.02, ToleranceType.Absolute).Figures;
                foreach (var figure in figures)
                {
                    var points = new List<PointF> { PointOf(figure.StartPoint) };
                    foreach (var segment in figure.Segments)
                    {
                        if (segment is LineSegment line) points.Add(PointOf(line.Point));
                        else if (segment is PolyLineSegment polyline) points.AddRange(polyline.Points.Select(PointOf));
                    }
                    if (points.Count < 2) continue;
                    path.StartFigure();
                    path.AddLines(points.ToArray());
                    if (figure.IsClosed) path.CloseFigure();
                }
                break;
            case "rect":
                var radius = Number(element, "rx");
                path.Dispose();
                return AmberTheme.Rounded(new RectangleF(Number(element, "x"), Number(element, "y"),
                    Number(element, "width"), Number(element, "height")), radius);
            case "circle":
                var r = Number(element, "r");
                path.AddEllipse(Number(element, "cx") - r, Number(element, "cy") - r, r * 2, r * 2);
                break;
            default:
                path.Dispose();
                throw new InvalidDataException($"Elemento inesperado no ícone Amber: {element.Name.LocalName}.");
        }
        return path;
    }

    private static PointF PointOf(System.Windows.Point point) => new((float)point.X, (float)point.Y);

    private static float Number(XElement element, string name) =>
        float.Parse((string?)element.Attribute(name) ?? "0", CultureInfo.InvariantCulture);

    private static bool Paints(XElement element, XElement root, string attribute) =>
        ((string?)element.Attribute(attribute) ?? (string?)root.Attribute(attribute)) == "currentColor";
}
