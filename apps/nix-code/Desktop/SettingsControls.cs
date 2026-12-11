using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed class SettingsChoice : UserControl
{
    private readonly FluentButton button;
    private readonly ContextMenuStrip menu = Theme.Menu();
    private int selected = -1;
    public List<string> Items { get; } = [];
    public event EventHandler? SelectedIndexChanged;

    public SettingsChoice(params string[] items)
    {
        Items.AddRange(items);
        button = Theme.Button("", Open);
        button.TrailingGlyph = FluentIcon.Down;
        button.Dock = DockStyle.Fill;
        button.Tone = ButtonTone.Surface;
        button.FormField = true;
        button.TextAlign = ContentAlignment.MiddleLeft;
        menu.Closed += (_, e) =>
        {
            if (e.CloseReason == ToolStripDropDownCloseReason.Keyboard && !IsDisposed)
                BeginInvoke(() => { if (FindForm() == Form.ActiveForm && button.CanFocus) button.Focus(); });
        };
        Controls.Add(button);
        if (items.Length > 0) SelectedIndex = 0;
    }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int SelectedIndex
    {
        get => selected;
        set
        {
            if (selected == value) return;
            selected = value;
            button.Text = SelectedItem ?? "";
            SelectedIndexChanged?.Invoke(this, EventArgs.Empty);
        }
    }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal string? SelectedItem
    {
        get => selected >= 0 && selected < Items.Count ? Items[selected] : null;
        set => SelectedIndex = value is null ? -1 : Items.IndexOf(value);
    }

    protected override bool ProcessCmdKey(ref System.Windows.Forms.Message msg, Keys keyData)
    {
        if (keyData == Keys.F4 || keyData == (Keys.Alt | Keys.Down))
        {
            Open();
            return true;
        }
        return base.ProcessCmdKey(ref msg, keyData);
    }

    private void Open()
    {
        menu.MinimumSize = new Size(Width, 0);
        while (menu.Items.Count > 0) menu.Items[0].Dispose();
        for (var index = 0; index < Items.Count; index++)
        {
            var choice = index;
            var item = new ToolStripMenuItem(Items[index]) { Checked = selected == index };
            item.Click += (_, _) => SelectedIndex = choice;
            menu.Items.Add(item);
        }
        menu.Show(button, new Point(0, Height));
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) menu.Dispose();
        base.Dispose(disposing);
    }
}

internal sealed class SettingsSwitch : CheckBox
{
    public SettingsSwitch()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        CheckAlign = ContentAlignment.MiddleRight;
        Cursor = Cursors.Hand;
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.Clear(BackColor);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        var width = LogicalToDeviceUnits(34);
        var height = LogicalToDeviceUnits(20);
        var track = new Rectangle(Width - width - LogicalToDeviceUnits(2), (Height - height) / 2, width, height);
        using var shape = new GraphicsPath();
        shape.AddRoundedRectangle(track, new SizeF(height / 2f, height / 2f));
        using var fill = new SolidBrush(Checked ? Theme.Gold : Theme.Control);
        var hover = ClientRectangle.Contains(PointToClient(Cursor.Position));
        using var border = new Pen(Focused && ShowFocusCues ? Theme.Gold : hover ? Theme.Muted : Theme.Edge);
        g.FillPath(fill, shape);
        g.DrawPath(border, shape);
        var inset = LogicalToDeviceUnits(4);
        var knob = height - 2 * inset;
        using var thumb = new SolidBrush(Checked ? (Theme.HighContrast ? SystemColors.HighlightText : Theme.Canvas) : Theme.Muted);
        g.FillEllipse(thumb, Checked ? track.Right - inset - knob : track.Left + inset, track.Top + inset, knob, knob);
        if (Focused && ShowFocusCues)
        {
            using var outline = AmberTheme.Rounded(Rectangle.Inflate(track, LogicalToDeviceUnits(2), LogicalToDeviceUnits(2)), height / 2f + 2);
            g.DrawPath(border, outline);
        }
    }

    protected override void OnCheckedChanged(EventArgs e)
    {
        base.OnCheckedChanged(e);
        Invalidate();
    }

    protected override void OnMouseEnter(EventArgs e) { base.OnMouseEnter(e); Invalidate(); }
    protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); Invalidate(); }
    protected override void OnGotFocus(EventArgs e) { base.OnGotFocus(e); Invalidate(); }
    protected override void OnLostFocus(EventArgs e) { base.OnLostFocus(e); Invalidate(); }
}

internal sealed class SettingsNumber : UserControl
{
    private readonly TextBox input = Theme.Field();
    private readonly int minimum;
    private readonly int maximum;
    private int last;

    public SettingsNumber(int minimum, int maximum)
    {
        this.minimum = minimum;
        this.maximum = maximum;
        var minus = Theme.IconButton("−", FluentIcon.Minus, () => Value--);
        var plus = Theme.IconButton("+", FluentIcon.Add, () => Value++);
        var surface = SettingsRows.Field(input);
        input.MaxLength = 3;
        input.TextAlign = HorizontalAlignment.Center;
        input.KeyDown += (_, e) =>
        {
            if (e.KeyCode is not (Keys.Up or Keys.Down)) return;
            Value += e.KeyCode == Keys.Up ? 1 : -1;
            e.SuppressKeyPress = true;
        };
        input.Leave += (_, _) => Value = Value;
        Controls.AddRange([surface, minus, plus]);
        Value = minimum;
        Resize += (_, _) =>
        {
            var size = LogicalToDeviceUnits(29);
            minus.SetBounds(0, 0, size, Height);
            plus.SetBounds(Width - size, 0, size, Height);
            surface.SetBounds(size, 0, Math.Max(0, Width - size * 2), Height);
        };
    }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int Value
    {
        get => int.TryParse(input.Text, out var value) ? Math.Clamp(value, minimum, maximum) : last;
        set
        {
            last = Math.Clamp(value, minimum, maximum);
            input.Text = last.ToString();
        }
    }
}

internal sealed class SettingsRows : Panel
{
    private readonly Label name;
    private readonly Label description;
    private readonly Control[] fields;
    private readonly Panel divider = new() { BackColor = Theme.Edge };

    public SettingsRows(string title, string detail, Control[] fields)
    {
        name = Theme.Label(title);
        name.Font = Theme.Semibold;
        description = Theme.Label(detail, true);
        description.Font = Theme.Small;
        this.fields = fields;
        foreach (var field in fields)
        {
            if (string.IsNullOrEmpty(field.AccessibleName))
                field.AccessibleName = title;
            if (field is RoundedSurface { Controls.Count: 1 } surface)
                surface.Controls[0].AccessibleName ??= title;
        }
        Controls.AddRange([divider, name, description, ..fields]);
    }

    public static RoundedSurface Field(TextBox field)
    {
        var fill = Theme.Pick(AmberTheme.Surface, SystemColors.Window);
        var surface = new RoundedSurface { Radius = 8, Fill = fill, Stroke = true, StrokeColor = Theme.FieldEdge, FocusStroke = true };
        field.BackColor = fill;
        field.BorderStyle = BorderStyle.None;
        surface.Controls.Add(field);
        surface.Resize += (_, _) =>
        {
            var inset = surface.LogicalToDeviceUnits(10);
            field.SetBounds(inset, Math.Max(0, (surface.Height - field.PreferredHeight) / 2),
                Math.Max(0, surface.Width - inset * 2), field.PreferredHeight);
        };
        field.GotFocus += (_, _) => surface.Invalidate();
        field.LostFocus += (_, _) => surface.Invalidate();
        return surface;
    }

    public int Arrange(int width)
    {
        int Ui(int value) => LogicalToDeviceUnits(value);
        var widths = fields.Select(field => Math.Min(width, FieldWidth(field, width))).ToArray();
        var gap = Ui(8);
        var span = widths.Sum() + Math.Max(0, widths.Length - 1) * gap;
        var sideBySide = width - span - Ui(14) >= Ui(150);
        var words = sideBySide ? width - span - Ui(14) : width;
        name.MaximumSize = description.MaximumSize = new Size(words, 0);
        name.Location = new Point(0, Ui(11));
        description.Location = new Point(0, name.Bottom + Ui(4));
        var textEnd = description.Text.Length == 0 ? name.Bottom : description.Bottom;
        var rowHeight = Math.Max(Ui(58), textEnd + Ui(11));
        var standardFieldHeight = Ui(32);
        var y = sideBySide ? (rowHeight - standardFieldHeight) / 2 : textEnd + Ui(8);
        var x = Math.Max(0, width - span);
        var lastBottom = y;

        for (var i = 0; i < fields.Length; i++)
        {
            var field = fields[i];
            var fieldHeight = field switch
            {
                RichTextBox => Ui(190),
                SettingsShortcuts shortcuts => shortcuts.ContentHeight,
                _ => standardFieldHeight
            };
            if (x + widths[i] > width || span > width)
            {
                x = width - widths[i];
                if (i > 0) y = lastBottom + gap;
            }
            field.Dock = DockStyle.None;
            field.AutoSize = false;
            field.SetBounds(x, y, widths[i], fieldHeight);
            x += widths[i] + gap;
            lastBottom = Math.Max(lastBottom, field.Bottom);
            rowHeight = Math.Max(rowHeight, field.Bottom + Ui(11));
        }

        divider.SetBounds(0, 0, width, 1);
        return rowHeight;
    }

    private int FieldWidth(Control field, int width) => field switch
    {
        SettingsNumber => LogicalToDeviceUnits(106),
        SettingsSwitch => LogicalToDeviceUnits(42),
        SettingsChoice => LogicalToDeviceUnits(216),
        RoundedSurface => Math.Min(LogicalToDeviceUnits(360), Math.Max(LogicalToDeviceUnits(165), width * 45 / 100)),
        RichTextBox or SettingsShortcuts => width,
        _ => Math.Max(LogicalToDeviceUnits(58), field.GetPreferredSize(Size.Empty).Width)
    };
}

internal sealed class SettingsShortcuts : Panel
{
    private const int RowHeight = 31;

    public SettingsShortcuts(params (string Caption, string[] Keys)[] shortcuts)
    {
        foreach (var (caption, keys) in shortcuts)
        {
            var line = new ShortcutLine(caption, keys) { Dock = DockStyle.Top };
            Controls.Add(line);
            line.BringToFront();
        }
        Resize += (_, _) =>
        {
            foreach (Control line in Controls) line.Height = LogicalToDeviceUnits(RowHeight);
        };
    }

    internal int ContentHeight => Controls.Count * LogicalToDeviceUnits(RowHeight);

    private sealed class ShortcutLine : Label
    {
        private readonly string caption;
        private readonly string[] keys;

        public ShortcutLine(string caption, string[] keys)
        {
            this.caption = caption;
            this.keys = keys;
            AccessibleName = caption + ", " + string.Join(" + ", keys);
            AccessibleRole = AccessibleRole.StaticText;
            Height = RowHeight;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            int Ui(int value) => LogicalToDeviceUnits(value);
            const TextFormatFlags format = TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine |
                TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
            var right = Width - 1;
            using var fill = new SolidBrush(Theme.Control);
            using var edge = new Pen(Theme.Edge);
            foreach (var key in keys.Reverse())
            {
                var w = Math.Max(Ui(23), TextRenderer.MeasureText(g, key, Theme.Small, Size.Empty, format).Width + Ui(12));
                var box = new Rectangle(right - w, (Height - Ui(21)) / 2, w, Ui(21));
                using var corner = AmberTheme.Rounded(box, Ui(5));
                g.FillPath(fill, corner);
                g.DrawPath(edge, corner);
                TextRenderer.DrawText(g, key, Theme.Small, box, Theme.Ink, format | TextFormatFlags.HorizontalCenter);
                right = box.Left - Ui(5);
            }
            TextRenderer.DrawText(g, caption, Theme.Sans, new Rectangle(0, 0, Math.Max(0, right - Ui(10)), Height),
                Theme.Ink, format | TextFormatFlags.EndEllipsis);
        }
    }
}
