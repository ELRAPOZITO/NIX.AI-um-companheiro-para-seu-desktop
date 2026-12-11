using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed partial class MainWindow
{
    private Rectangle ComposerMenuArea()
    {
        var area = Screen.FromControl(this).WorkingArea;
        area.Inflate(-Ui(8), -Ui(8));
        var client = RectangleToScreen(ClientRectangle);
        var left = Math.Max(client.Left + Ui(8), area.Left);
        var right = Math.Min(client.Right - Ui(8), area.Right);
        var top = Math.Max(client.Top + TitleHeight, area.Top);
        var bottom = Math.Min(composer.PointToScreen(new Point(0, composer.Padding.Top)).Y - Ui(AmberTheme.MenuGap), area.Bottom);
        return Rectangle.FromLTRB(left, top, Math.Max(left + 1, right), Math.Max(top + 1, bottom));
    }

    private void ShowComposerMenu(ContextMenuStrip menu, Control anchor, int width)
    {
        var area = ComposerMenuArea();
        var at = anchor.PointToScreen(Point.Empty);
        var maxHeight = area.Height;
        if (anchor == sessionPicker && area.Width < Ui(width + 224 + AmberTheme.SubmenuGap))
        {
            var choices = menu.Items.OfType<ComposerSubmenu>()
                .Max(item => MeasurePopup(item.DropDown, 224, area.Width).Height);
            var spare = area.Height - choices - Ui(AmberTheme.SubmenuGap);
            maxHeight = Math.Max(area.Height * 56 / 100, spare);
        }
        FitPopup(menu, width, area.Width, maxHeight);
        menu.Show(anchor, anchor.PointToClient(new Point(at.X, area.Bottom)), ToolStripDropDownDirection.AboveRight);
#if DEBUG
        amberActiveMenu = menu;
#endif
        menu.Location = new Point(Math.Clamp(at.X, area.Left, Math.Max(area.Left, area.Right - menu.Width)),
            Math.Max(area.Top, area.Bottom - menu.Height));
    }

    private void RestoreComposerFocus(Control anchor, ToolStripDropDownClosedEventArgs e)
    {
        if (e.CloseReason != ToolStripDropDownCloseReason.Keyboard) return;
        // O ToolStrip ainda encerra o modo de menu e restaura a janela nativa.
        BeginInvoke(() =>
        {
            if (Form.ActiveForm == this && anchor.CanFocus) anchor.Focus();
        });
    }

    private Size FitPopup(ToolStripDropDown popup, int minimumWidth, int availableWidth, int availableHeight)
    {
        var size = MeasurePopup(popup, minimumWidth, availableWidth);
        popup.AutoSize = false;
        return popup.Size = new Size(size.Width, Math.Min(size.Height, availableHeight));
    }

    private Size MeasurePopup(ToolStripDropDown popup, int minimumWidth, int availableWidth)
    {
        Theme.ApplyMenuSpacing(popup, compactRows: true);
        var preferred = popup.GetPreferredSize(Size.Empty);
        var maximumWidth = Math.Min(Ui(360), availableWidth);
        var width = Math.Clamp(preferred.Width + Ui(12), Math.Min(Ui(minimumWidth), maximumWidth), maximumWidth);
        return new Size(width, preferred.Height);
    }

    private sealed class ComposerSubmenu : ToolStripMenuItem
    {
        private readonly MainWindow window;
        private Point? location;

        public ComposerSubmenu(MainWindow window, string label, FluentIcon glyph = FluentIcon.None) : base(label)
        {
            this.window = window;
            Theme.StyleSubmenu(this, compactRows: true);
            if (glyph != FluentIcon.None) Theme.SetMenuIcon(this, glyph);
        }

        protected override Point DropDownLocation => location ?? base.DropDownLocation;

        protected override void OnDropDownShow(EventArgs e)
        {
            location = null;
            if (Owner is ToolStripDropDown parent) PositionIn(parent);
            base.OnDropDownShow(e);
        }

        private void PositionIn(ToolStripDropDown parent)
        {
            var area = window.ComposerMenuArea();
            var submenu = DropDown;
            var menu = parent.Bounds;
            var line = parent.PointToScreen(Bounds.Location);
            var size = window.FitPopup(submenu, 224, area.Width, area.Height);
            var width = size.Width;
            var height = size.Height;
            var gap = window.Ui(AmberTheme.SubmenuGap);
            var right = menu.Right + gap;
            var left = menu.Left - gap - width;
            var y = Math.Clamp(line.Y, area.Top, Math.Max(area.Top, area.Bottom - height));
            if (right + width <= area.Right) { location = new Point(right, y); return; }
            if (left >= area.Left) { location = new Point(left, y); return; }

            var above = Math.Max(0, menu.Top - gap - area.Top);
            var below = Math.Max(0, area.Bottom - menu.Bottom - gap);
            var opensAbove = above >= height || above >= below;
            height = Math.Min(height, Math.Max(window.Ui(AmberTheme.MenuRowHeight), opensAbove ? above : below));
            submenu.Height = height;
            var x = Math.Clamp(menu.Left, area.Left, Math.Max(area.Left, area.Right - width));
            var vertical = opensAbove ? menu.Top - gap - height : menu.Bottom + gap;
            location = new Point(x, Math.Clamp(vertical, area.Top, Math.Max(area.Top, area.Bottom - height)));
        }
    }

    private sealed class IntelligencePreview(string label, string detail, Color top, Color bottom) : ToolStripMenuItem(label)
    {
        public override Size GetPreferredSize(Size constrainingSize)
        {
            var size = base.GetPreferredSize(constrainingSize);
            return new Size(size.Width, Owner?.LogicalToDeviceUnits(58) ?? 58);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var scale = Height / 58f;
            var swatch = new RectangleF(12 * scale, (Height - 18 * scale) / 2, 18 * scale, 18 * scale);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using var tint = new LinearGradientBrush(swatch, Theme.Pick(top, SystemColors.WindowText),
                Theme.Pick(bottom, SystemColors.WindowText), LinearGradientMode.Vertical);
            e.Graphics.FillEllipse(tint, swatch);
            var textLeft = (int)Math.Round(40 * scale);
            var flags = TextFormatFlags.NoPrefix | TextFormatFlags.EndEllipsis | TextFormatFlags.VerticalCenter;
            var line = (int)Math.Round(19 * scale);
            var width = Math.Max(0, Width - textLeft - 8);
            TextRenderer.DrawText(e.Graphics, Text, Theme.Semibold,
                new Rectangle(textLeft, Height / 2 - line, width, line), Theme.Ink, flags);
            TextRenderer.DrawText(e.Graphics, detail, Theme.Small,
                new Rectangle(textLeft, Height / 2, width, line), Theme.Muted, flags);
        }

        protected override AccessibleObject CreateAccessibilityInstance() => new PreviewAccessibility(this);

        private sealed class PreviewAccessibility(IntelligencePreview owner) : ToolStripItemAccessibleObject(owner)
        {
            public override AccessibleRole Role => AccessibleRole.StaticText;
            public override string? Description => owner.AccessibleDescription;
        }
    }
}
