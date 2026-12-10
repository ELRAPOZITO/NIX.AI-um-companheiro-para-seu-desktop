namespace NixCode;

internal static class Theme
{
    public static readonly Color Canvas = Color.FromArgb(21, 21, 20);
    public static readonly Color Panel = Color.FromArgb(27, 26, 24);
    public static readonly Color Control = Color.FromArgb(35, 33, 30);
    public static readonly Color Edge = Color.FromArgb(59, 55, 48);
    public static readonly Color Ink = Color.FromArgb(238, 232, 220);
    public static readonly Color Muted = Color.FromArgb(183, 175, 161);
    public static readonly Color Gold = Color.FromArgb(239, 193, 112);
    public static readonly Font Sans = new("Segoe UI", 10);
    public static readonly Font Code = new("Consolas", 11);

    public static Button Button(string title, Action click, bool accent = false)
    {
        var button = new Button
        {
            Text = title, AutoSize = true, MinimumSize = new(48, 31), FlatStyle = FlatStyle.Flat,
            BackColor = accent ? Gold : Control, ForeColor = accent ? Canvas : Ink,
            Cursor = Cursors.Hand, Padding = new(8, 0, 8, 0), Margin = new(0, 0, 6, 0)
        };
        button.FlatAppearance.BorderColor = accent ? Gold : Edge;
        button.Click += (_, _) => click();
        return button;
    }

    public static FlowLayoutPanel Row(params Control[] controls)
    {
        var row = new FlowLayoutPanel
        {
            FlowDirection = FlowDirection.LeftToRight, WrapContents = false, AutoSize = true,
            Padding = new(10, 7, 6, 7), Dock = DockStyle.Top
        };
        row.Controls.AddRange(controls);
        return row;
    }

    public static Label Label(string text, bool muted = false) => new()
    {
        Text = text, AutoSize = true, ForeColor = muted ? Muted : Ink,
        Margin = new(0, 6, 10, 0)
    };

    public static TextBox Field(string placeholder = "") => new()
    {
        BorderStyle = BorderStyle.FixedSingle, BackColor = Control, ForeColor = Ink, PlaceholderText = placeholder,
        Margin = new(0, 3, 6, 0)
    };

    public static RichTextBox TextPanel(bool code = false) => new()
    {
        Dock = DockStyle.Fill, BackColor = Canvas, ForeColor = Ink, Font = code ? Code : Sans,
        BorderStyle = BorderStyle.None, ReadOnly = true, WordWrap = !code,
        HideSelection = false, DetectUrls = false, ScrollBars = RichTextBoxScrollBars.Both
    };

    public static ComboBox Combo(params string[] choices)
    {
        var box = new ComboBox
        {
            DropDownStyle = ComboBoxStyle.DropDownList, FlatStyle = FlatStyle.Flat,
            BackColor = Control, ForeColor = Ink, Margin = new(0, 3, 6, 0)
        };
        box.Items.AddRange(choices);
        if (choices.Length > 0) box.SelectedIndex = 0;
        return box;
    }

    public static SplitContainer Split(bool horizontal, int distance, int first, int second) => new()
    {
        Dock = DockStyle.Fill, Orientation = horizontal ? Orientation.Horizontal : Orientation.Vertical,
        Size = new(1350, 760), SplitterDistance = distance, Panel1MinSize = first,
        Panel2MinSize = second, SplitterWidth = 6, BackColor = Edge
    };

    public static void Place(Panel parent, Control body, params Control[] rows)
    {
        parent.BackColor = Panel;
        parent.Controls.Add(body);
        foreach (var control in rows.Reverse()) parent.Controls.Add(control);
    }
}
