using System.Diagnostics;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

namespace NixCode;

internal static class SettingsStyle
{
    private static readonly string BodyFamily = Theme.Sans.FontFamily.Name;
    private static readonly string HeadingFamily = Theme.SettingsTitle.FontFamily.Name;
    internal static readonly Font Body = new(BodyFamily, 10.5f);
    internal static readonly Font Small = new(BodyFamily, 8.75f);
    internal static readonly Font Label = new(HeadingFamily, 10.5f);
    internal static readonly Font NavigationTitle = new(HeadingFamily, 12.75f);
    internal static readonly Font Title = new(HeadingFamily, 18);
    internal static int ButtonWidth(Control button) => button.GetPreferredSize(Size.Empty).Width + button.LogicalToDeviceUnits(10);
    internal static Color Heading => Theme.Pick(AmberTheme.Vanilla, SystemColors.WindowText);
    internal static Color Surface => Theme.Pick(AmberTheme.Surface, SystemColors.Window);
    internal static Color Divider => Theme.Pick(
        AmberTheme.Composite(Color.FromArgb(37, 202, 161, 111), AmberTheme.Espresso), SystemColors.WindowText);

    private const uint GetClientAreaAnimation = 0x1042;

    internal static bool AllowsMotion(bool reduced) =>
        !reduced && !Theme.HighContrast && SystemParametersInfo(GetClientAreaAnimation, 0, out var enabled, 0) && enabled != 0;

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SystemParametersInfo(uint action, uint parameter, out int value, uint flags);
}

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
        button.Font = SettingsStyle.Body;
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

    internal void NameInput(string title) => button.AccessibleDescription = title;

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
    private readonly System.Windows.Forms.Timer animation = new() { Interval = 15 };
    private double position;
    private double start;
    private long startedAt;

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool ReducedMotion { get; set; }

    public SettingsSwitch()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        CheckAlign = ContentAlignment.MiddleRight;
        Cursor = Cursors.Hand;
        animation.Tick += (_, _) =>
        {
            var elapsed = Stopwatch.GetElapsedTime(startedAt).TotalMilliseconds;
            var progress = SettingsStyle.AllowsMotion(ReducedMotion) ? Math.Min(1, elapsed / 140) : 1;
            position = start + (Destination - start) * (1 - Math.Pow(1 - progress, 3));
            if (progress >= 1) animation.Stop();
            Invalidate();
        };
    }

    private double Destination => Checked ? 1 : 0;

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.Clear(BackColor);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        int Ui(int value) => LogicalToDeviceUnits(value);
        var width = Ui(34);
        var height = Ui(20);
        var track = new RectangleF(Width - width - Ui(3), (Height - height) / 2f, width - 1, height - 1);
        using var shape = AmberTheme.Rounded(track, height / 2f);
        var trackColor = Checked ? Theme.Gold : Theme.Pick(AmberTheme.Cocoa, SystemColors.Window);
        var knobColor = Checked ? Theme.Pick(AmberTheme.Espresso, SystemColors.HighlightText) : Theme.Muted;
        var rim = Theme.Pick(AmberTheme.Composite(Color.FromArgb(101, 202, 161, 111), trackColor), SystemColors.WindowText);
        if (!Enabled)
        {
            trackColor = Theme.Pick(AmberTheme.Surface, SystemColors.Control);
            knobColor = Theme.Pick(AmberTheme.Composite(Color.FromArgb(120, Theme.Muted), trackColor), SystemColors.GrayText);
            rim = Theme.FieldEdge;
        }
        else if (ClientRectangle.Contains(PointToClient(Cursor.Position)))
            rim = Theme.Pick(Theme.Muted, SystemColors.Highlight);

        using var fill = new SolidBrush(trackColor);
        using var border = new Pen(rim);
        g.FillPath(fill, shape);
        g.DrawPath(border, shape);
        var inset = Ui(4);
        var knob = Ui(12);
        var x = track.Left + inset + (float)position * (width - 2 * inset - knob);
        using var thumb = new SolidBrush(knobColor);
        g.FillEllipse(thumb, x, track.Top + inset, knob, knob);
        if (Focused && ShowFocusCues)
        {
            using var outline = AmberTheme.Rounded(RectangleF.Inflate(track, Ui(2), Ui(2)), height / 2f + Ui(2));
            using var focus = new Pen(Theme.Gold, Ui(2));
            g.DrawPath(focus, outline);
        }
    }

    protected override void OnCheckedChanged(EventArgs e)
    {
        base.OnCheckedChanged(e);
        if (IsHandleCreated && Visible && Enabled && SettingsStyle.AllowsMotion(ReducedMotion))
        {
            start = position;
            startedAt = Stopwatch.GetTimestamp();
            animation.Start();
        }
        else FinishAnimation();
        Invalidate();
    }

    private void FinishAnimation()
    {
        animation.Stop();
        position = Destination;
    }

    protected override void OnVisibleChanged(EventArgs e)
    {
        base.OnVisibleChanged(e);
        if (!Visible) FinishAnimation();
    }

    protected override void OnMouseEnter(EventArgs e) { base.OnMouseEnter(e); Invalidate(); }
    protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); Invalidate(); }
    protected override void OnGotFocus(EventArgs e) { base.OnGotFocus(e); Invalidate(); }
    protected override void OnLostFocus(EventArgs e) { base.OnLostFocus(e); Invalidate(); }

    protected override void Dispose(bool disposing)
    {
        if (disposing) animation.Dispose();
        base.Dispose(disposing);
    }
}

internal sealed class SettingsSwatch : Button
{
    public SettingsSwatch()
    {
        Cursor = Cursors.Hand;
        SetStyle(ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.Clear(Parent?.BackColor ?? Theme.Canvas);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        int Ui(int value) => LogicalToDeviceUnits(value);
        var outer = new RectangleF(1, 1, Width - 3, Height - 3);
        using var shape = AmberTheme.Rounded(outer, Ui(6));
        using var fill = new SolidBrush(SettingsStyle.Surface);
        var keyboardFocus = Focused && ShowFocusCues;
        var hover = ClientRectangle.Contains(PointToClient(Cursor.Position));
        using var border = new Pen(keyboardFocus ? Theme.Gold : hover ? Theme.Muted : Theme.FieldEdge,
            keyboardFocus ? Ui(2) : 1);
        g.FillPath(fill, shape);
        g.DrawPath(border, shape);
        var sample = RectangleF.Inflate(outer, -Ui(5), -Ui(6));
        if (sample.Width <= 0 || sample.Height <= 0) return;
        using var chip = AmberTheme.Rounded(sample, Ui(3));
        using var color = new SolidBrush(BackColor);
        g.FillPath(color, chip);
        if (Theme.HighContrast) g.DrawPath(SystemPens.WindowText, chip);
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
        minus.MinimumSize = plus.MinimumSize = Size.Empty;
        var surface = new RoundedSurface { Dock = DockStyle.Fill, Radius = 8, Fill = SettingsStyle.Surface,
            Stroke = true, StrokeColor = Theme.FieldEdge, FocusStroke = true, BackColor = SettingsStyle.Surface };
        SetStyle(ControlStyles.Selectable, false);
        TabStop = false;
        minus.TabIndex = 0;
        input.TabIndex = 1;
        plus.TabIndex = 2;
        input.Font = SettingsStyle.Body;
        input.BackColor = SettingsStyle.Surface;
        input.BorderStyle = BorderStyle.None;
        input.MaxLength = 3;
        input.TextAlign = HorizontalAlignment.Center;
        input.KeyDown += (_, e) =>
        {
            if (e.KeyCode is not (Keys.Up or Keys.Down)) return;
            Value += e.KeyCode == Keys.Up ? 1 : -1;
            e.SuppressKeyPress = true;
        };
        input.Leave += (_, _) => Value = Value;
        surface.Controls.AddRange([minus, input, plus]);
        Controls.Add(surface);
        foreach (var child in surface.Controls.Cast<Control>())
        {
            child.GotFocus += (_, _) => surface.Invalidate();
            child.LostFocus += (_, _) => surface.Invalidate();
        }
        Value = minimum;
        surface.Resize += (_, _) =>
        {
            var step = LogicalToDeviceUnits(19);
            var edge = LogicalToDeviceUnits(5);
            minus.SetBounds(edge, edge, step, Math.Max(0, surface.Height - 2 * edge));
            plus.SetBounds(surface.Width - step - edge, edge, step, Math.Max(0, surface.Height - 2 * edge));
            input.SetBounds(minus.Right, Math.Max(0, (surface.Height - input.PreferredHeight) / 2),
                Math.Max(0, plus.Left - minus.Right), input.PreferredHeight);
        };
    }

    internal void NameInput(string title) => input.AccessibleName = title;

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
    private readonly Panel divider = new() { BackColor = SettingsStyle.Divider };

    public SettingsRows(string title, string detail, Control[] fields)
    {
        name = Theme.Label(title);
        name.Font = SettingsStyle.Label;
        description = Theme.Label(detail, true);
        description.Font = SettingsStyle.Small;
        this.fields = fields;
        foreach (var field in fields)
        {
            if (field is not Button && string.IsNullOrEmpty(field.AccessibleName))
                field.AccessibleName = title;
            if (field is RoundedSurface { Controls.Count: 1 } surface)
                surface.Controls[0].AccessibleName ??= title;
            if (field is SettingsNumber number) number.NameInput(title);
            if (field is SettingsChoice choice) choice.NameInput(title);
        }
        Controls.AddRange([divider, name, description, ..fields]);
    }

    public static RoundedSurface Field(TextBox field, int radius = 8)
    {
        var fill = Theme.Pick(AmberTheme.Surface, SystemColors.Window);
        var surface = new RoundedSurface { Radius = radius, Fill = fill, Stroke = true, StrokeColor = Theme.FieldEdge, FocusStroke = true };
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
        var gap = Ui(6);
        var span = widths.Sum() + Math.Max(0, widths.Length - 1) * gap;
        var sideBySide = width - span - Ui(16) >= Ui(150);
        var words = sideBySide && fields.Length > 0 ? width - span - Ui(16) : width;
        name.MaximumSize = description.MaximumSize = new Size(words, 0);
        var hasDetail = description.Text.Length != 0;
        var textHeight = name.Height + (hasDetail ? Ui(4) + description.Height : 0);
        var rowHeight = Math.Max(Ui(hasDetail ? 60 : 58), textHeight + Ui(20));
        name.Location = new Point(0, sideBySide || fields.Length == 0 ? (rowHeight - textHeight) / 2 : Ui(10));
        description.Location = new Point(0, name.Bottom + Ui(4));
        var textEnd = hasDetail ? description.Bottom : name.Bottom;
        var standardHeight = Ui(32);
        var y = sideBySide ? (rowHeight - standardHeight) / 2 : textEnd + Ui(fields.FirstOrDefault() is SettingsShortcuts ? 4 : 8);

        for (var first = 0; first < fields.Length;)
        {
            var last = first + 1;
            var lineWidth = widths[first];
            while (last < fields.Length && lineWidth + gap + widths[last] <= width)
            {
                lineWidth += gap + widths[last];
                last++;
            }

            var x = width - lineWidth;
            var bottom = y;
            for (var i = first; i < last; i++)
            {
                var field = fields[i];
                var height = field switch
                {
                    RichTextBox => Ui(190),
                    SettingsShortcuts shortcuts => shortcuts.GetPreferredSize(new Size(Math.Min(width, Ui(570)), 0)).Height,
                    _ => standardHeight
                };
                field.Dock = DockStyle.None;
                field.AutoSize = false;
                field.SetBounds(x, y, field is SettingsShortcuts ? Math.Min(width, Ui(570)) : widths[i], height);
                x += widths[i] + gap;
                bottom = Math.Max(bottom, field.Bottom);
            }
            y = bottom + gap;
            rowHeight = Math.Max(rowHeight, bottom + Ui(10));
            first = last;
        }

        divider.SetBounds(0, 0, width, Ui(1));
        return rowHeight;
    }

    private int FieldWidth(Control field, int width) => field switch
    {
        SettingsNumber => LogicalToDeviceUnits(86),
        SettingsSwitch => LogicalToDeviceUnits(40),
        SettingsSwatch => LogicalToDeviceUnits(39),
        SettingsChoice or RoundedSurface => LogicalToDeviceUnits(216),
        RichTextBox or SettingsShortcuts => width,
        _ => Math.Max(LogicalToDeviceUnits(58), SettingsStyle.ButtonWidth(field))
    };
}

internal sealed class SettingsShortcuts : Label
{
    public SettingsShortcuts(params (string Caption, string[] Keys)[] shortcuts)
    {
        Font = SettingsStyle.Small;
        ForeColor = Theme.Muted;
        Text = string.Join("   ", shortcuts.Select(shortcut => string.Join("+", shortcut.Keys) + " · " + shortcut.Caption.Replace(' ', '\u00A0')));
        AccessibleName = Text;
        AccessibleRole = AccessibleRole.StaticText;
    }
}
