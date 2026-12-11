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
        button = Theme.Button("", Open, icon: FluentIcon.Down);
        button.Dock = DockStyle.Fill;
        button.Tone = ButtonTone.Surface;
        button.TextAlign = ContentAlignment.MiddleLeft;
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
        var width = LogicalToDeviceUnits(42);
        var height = LogicalToDeviceUnits(23);
        var track = new Rectangle(Width - width - 4, (Height - height) / 2, width, height);
        using var shape = new GraphicsPath();
        shape.AddRoundedRectangle(track, new SizeF(height / 2f, height / 2f));
        using var fill = new SolidBrush(Checked ? Theme.Gold : Theme.Control);
        using var border = new Pen(Focused || ClientRectangle.Contains(PointToClient(Cursor.Position)) ? Theme.Gold : Theme.Edge);
        g.FillPath(fill, shape);
        g.DrawPath(border, shape);
        var inset = LogicalToDeviceUnits(4);
        var knob = height - 2 * inset;
        using var thumb = new SolidBrush(Checked ? (Theme.HighContrast ? SystemColors.HighlightText : Theme.Canvas) : Theme.Muted);
        g.FillEllipse(thumb, Checked ? track.Right - inset - knob : track.Left + inset, track.Top + inset, knob, knob);
        if (Focused && ShowFocusCues) ControlPaint.DrawFocusRectangle(g, ClientRectangle, Theme.Gold, BackColor);
    }

    protected override void OnCheckedChanged(EventArgs e)
    {
        base.OnCheckedChanged(e);
        Invalidate();
    }

    protected override void OnMouseEnter(EventArgs e) { base.OnMouseEnter(e); Invalidate(); }
    protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); Invalidate(); }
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
            var size = LogicalToDeviceUnits(32);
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
    private readonly Panel divider = new() { BackColor = Theme.ComposerStroke };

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
        var surface = new RoundedSurface { Radius = Theme.ControlRadius, Stroke = true };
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

    public int Arrange(int width, bool alignTrailing)
    {
        if (alignTrailing) return ArrangeTrailing(width);
        int Ui(int value) => LogicalToDeviceUnits(value);
        var gap = Ui(14);
        var narrow = width < Ui(610);
        var words = fields.Length == 0 || narrow ? width : Math.Min(width / 2, Ui(320));
        var y = Ui(16);
        name.MaximumSize = description.MaximumSize = new Size(Math.Max(1, words), 0);
        name.Location = new Point(0, y);
        description.Location = new Point(0, name.Bottom + Ui(4));
        var textEnd = description.Text.Length == 0 ? name.Bottom : description.Bottom;
        var x = narrow ? 0 : words + gap;
        var available = Math.Max(1, width - x);
        var fieldY = narrow ? textEnd + Ui(10) : y;
        var fieldEnd = y;
        foreach (var field in fields)
        {
            var fill = field is RoundedSurface or RichTextBox or SettingsChoice;
            var height = Ui(field is RichTextBox ? 210 : 34);
            var preferred = FieldWidth(field);
            var fieldWidth = fill ? available : Math.Min(available, Math.Max(Ui(54), preferred));
            if (x + fieldWidth > width)
            {
                x = narrow ? 0 : words + gap;
                fieldY = fieldEnd + Ui(6);
            }
            field.Dock = DockStyle.None;
            field.AutoSize = false;
            field.SetBounds(fill ? x : field is SettingsSwitch ? width - fieldWidth : x, fieldY, fieldWidth, height);
            x += fieldWidth + Ui(6);
            fieldEnd = Math.Max(fieldEnd, field.Bottom);
        }
        var heightTotal = Math.Max(textEnd, fieldEnd) + Ui(16);
        divider.SetBounds(0, 0, width, 1);
        return heightTotal;
    }

    private int ArrangeTrailing(int width)
    {
        int Ui(int value) => LogicalToDeviceUnits(value);
        var widths = fields.Select(field => Math.Min(width, Math.Max(Ui(54), FieldWidth(field)))).ToArray();
        var gap = Ui(6);
        var span = widths.Sum() + Math.Max(0, widths.Length - 1) * gap;
        var sideBySide = width - span - Ui(14) >= Ui(150);
        var words = sideBySide ? width - span - Ui(14) : width;
        name.MaximumSize = description.MaximumSize = new Size(words, 0);
        name.Location = new Point(0, Ui(11));
        description.Location = new Point(0, name.Bottom + Ui(4));
        var textEnd = description.Text.Length == 0 ? name.Bottom : description.Bottom;
        var fieldHeight = Ui(34);
        var rowHeight = Math.Max(Ui(58), textEnd + Ui(11));
        var y = sideBySide ? (rowHeight - fieldHeight) / 2 : textEnd + Ui(8);
        var x = Math.Max(0, width - span);

        for (var i = 0; i < fields.Length; i++)
        {
            var field = fields[i];
            if (x + widths[i] > width || span > width)
            {
                x = width - widths[i];
                if (i > 0) y += fieldHeight + gap;
            }
            field.Dock = DockStyle.None;
            field.AutoSize = false;
            field.SetBounds(x, y, widths[i], fieldHeight);
            x += widths[i] + gap;
            rowHeight = Math.Max(rowHeight, field.Bottom + Ui(11));
        }

        divider.SetBounds(0, 0, width, 1);
        return rowHeight;
    }

    private int FieldWidth(Control field) => field switch
    {
        SettingsNumber => LogicalToDeviceUnits(126),
        SettingsSwitch => LogicalToDeviceUnits(51),
        _ => field.GetPreferredSize(Size.Empty).Width
    };
}
