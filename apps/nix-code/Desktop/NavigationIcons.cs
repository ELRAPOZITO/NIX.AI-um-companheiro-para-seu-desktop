using System.Drawing.Drawing2D;

namespace NixCode;

// Desenhos do NIX em grade de 24 unidades, com o mesmo peso visual da família Fluent Regular.
internal static class NavigationIcons
{
    public static bool Draw(Graphics graphics, FluentIcon icon, RectangleF bounds, Color ink, bool selected)
    {
        if (icon is not (FluentIcon.Home or FluentIcon.Pane or FluentIcon.Back or FluentIcon.Forward or FluentIcon.Find or
            FluentIcon.Compose or FluentIcon.Folder or FluentIcon.Task or FluentIcon.Settings or FluentIcon.Options or FluentIcon.Down))
            return false;

        var state = graphics.Save();
        graphics.TranslateTransform(bounds.Left, bounds.Top);
        graphics.ScaleTransform(bounds.Width / 24f, bounds.Height / 24f);
        using var stroke = new Pen(ink, 1.65f)
        {
            StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round
        };
        using var brush = new SolidBrush(ink);

        void Line(params PointF[] points) => graphics.DrawLines(stroke, points);
        void Round(float x, float y, float w, float h, float corner)
        {
            using var path = new GraphicsPath();
            path.AddRoundedRectangle(new RectangleF(x, y, w, h), new SizeF(corner, corner));
            graphics.DrawPath(stroke, path);
        }

        switch (icon)
        {
            case FluentIcon.Home:
                using (var house = new GraphicsPath())
                {
                    house.AddLines([new PointF(4.5f, 10.4f), new PointF(10.7f, 4.9f)]);
                    house.AddBezier(10.7f, 4.9f, 11.5f, 4.15f, 12.5f, 4.15f, 13.3f, 4.9f);
                    house.AddLines([new PointF(13.3f, 4.9f), new PointF(19.5f, 10.4f), new PointF(19.5f, 17.5f)]);
                    house.AddBezier(19.5f, 17.5f, 19.5f, 18.65f, 18.65f, 19.5f, 17.5f, 19.5f);
                    house.AddLine(17.5f, 19.5f, 6.5f, 19.5f);
                    house.AddBezier(6.5f, 19.5f, 5.35f, 19.5f, 4.5f, 18.65f, 4.5f, 17.5f);
                    house.CloseFigure();
                    if (selected)
                    {
                        using var tint = new SolidBrush(Color.FromArgb(62, ink));
                        graphics.FillPath(tint, house);
                    }
                    graphics.DrawPath(stroke, house);
                }
                Line(new(9.5f, 19), new(9.5f, 13.5f), new(14.5f, 13.5f), new(14.5f, 19));
                break;
            case FluentIcon.Pane:
                Round(3.5f, 5, 17, 14, 2);
                Line(new(9, 5.5f), new(9, 18.5f));
                break;
            case FluentIcon.Back:
                Line(new(14.8f, 6), new(9.2f, 12), new(14.8f, 18));
                break;
            case FluentIcon.Forward:
                Line(new(9.2f, 6), new(14.8f, 12), new(9.2f, 18));
                break;
            case FluentIcon.Down:
                Line(new(7, 10), new(12, 15), new(17, 10));
                break;
            case FluentIcon.Find:
                graphics.DrawEllipse(stroke, 4, 4, 12, 12);
                Line(new(14.75f, 14.75f), new(20, 20));
                break;
            case FluentIcon.Compose:
                using (var note = new GraphicsPath())
                {
                    note.AddLines([new PointF(11, 5), new PointF(6.8f, 5)]);
                    note.AddBezier(6.8f, 5, 5.5f, 5, 5, 5.5f, 5, 6.8f);
                    note.AddLine(5, 6.8f, 5, 17.2f);
                    note.AddBezier(5, 17.2f, 5, 18.5f, 5.5f, 19, 6.8f, 19);
                    note.AddLine(6.8f, 19, 17.2f, 19);
                    note.AddBezier(17.2f, 19, 18.5f, 19, 19, 18.5f, 19, 17.2f);
                    note.AddLine(19, 17.2f, 19, 13);
                    graphics.DrawPath(stroke, note);
                }
                Line(new(10, 14), new(10.8f, 10.9f), new(17.2f, 4.5f), new(19.5f, 6.8f), new(13.1f, 13.2f), new(10, 14));
                break;
            case FluentIcon.Folder:
                using (var folder = new GraphicsPath())
                {
                    folder.AddLine(3.5f, 16.5f, 3.5f, 7);
                    folder.AddBezier(3.5f, 7, 3.5f, 6, 4, 5.5f, 5, 5.5f);
                    folder.AddLines([new PointF(5, 5.5f), new PointF(9.5f, 5.5f), new PointF(11.5f, 7.5f), new PointF(18.5f, 7.5f)]);
                    folder.AddBezier(18.5f, 7.5f, 19.5f, 7.5f, 20.5f, 8, 20.5f, 9);
                    folder.AddLine(20.5f, 9, 20.5f, 16.5f);
                    folder.AddBezier(20.5f, 16.5f, 20.5f, 17.5f, 20, 18.5f, 19, 18.5f);
                    folder.AddLine(19, 18.5f, 5, 18.5f);
                    folder.AddBezier(5, 18.5f, 4, 18.5f, 3.5f, 17.5f, 3.5f, 16.5f);
                    graphics.DrawPath(stroke, folder);
                }
                break;
            case FluentIcon.Task:
                foreach (var y in new[] { 6.6f, 12f, 17.4f })
                {
                    Line(new(4, y), new(5.6f, y + 1.4f), new(8.1f, y - 1.6f));
                    Line(new(11, y), new(20, y));
                }
                break;
            case FluentIcon.Settings:
                using (var gear = new GraphicsPath())
                {
                    var points = Enumerable.Range(0, 24).Select(i =>
                    {
                        var angle = (i - 1) * MathF.PI / 12;
                        var radius = i % 4 is 0 or 1 ? 8.6f : 7.05f;
                        return new PointF(12 + radius * MathF.Cos(angle), 12 + radius * MathF.Sin(angle));
                    }).ToArray();
                    gear.AddPolygon(points);
                    graphics.DrawPath(stroke, gear);
                }
                graphics.DrawEllipse(stroke, 9.2f, 9.2f, 5.6f, 5.6f);
                break;
            case FluentIcon.Options:
                foreach (var x in new[] { 6f, 12f, 18f }) graphics.FillEllipse(brush, x - 1, 11, 2, 2);
                break;
        }

        graphics.Restore(state);
        return true;
    }
}
