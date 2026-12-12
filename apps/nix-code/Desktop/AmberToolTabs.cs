namespace NixCode;

internal sealed class AmberToolTabs : Panel
{
    private readonly Panel pageHost = new AmberContentPanel { Dock = DockStyle.Fill };
    private readonly TabHeader header = new() { Dock = DockStyle.Top, AccessibleRole = AccessibleRole.PageTabList };
    private readonly Panel viewport = new AmberContentPanel();
    private readonly FluentButton back;
    private readonly FluentButton forward;
    private readonly List<(Panel Content, TabButton Tab)> pages = [];
    private int selectedIndex = -1;
    private int offset;
    private int scrollEnd;
    private readonly string selectedDescription;

    public AmberToolTabs(bool english)
    {
        Dock = DockStyle.Fill;
        AccessibleName = english ? "Tools" : "Ferramentas";
        selectedDescription = english ? "Selected tab" : "Aba selecionada";
        back = Theme.IconButton(english ? "Previous tabs" : "Abas anteriores", FluentIcon.Back,
            () => ScrollTabs(-LogicalToDeviceUnits(82)));
        forward = Theme.IconButton(english ? "Next tabs" : "Próximas abas", FluentIcon.Forward,
            () => ScrollTabs(LogicalToDeviceUnits(82)));
        back.AutoSize = forward.AutoSize = false;
        back.MinimumSize = forward.MinimumSize = Size.Empty;
        back.TabStop = forward.TabStop = false;
        header.GetSelectedTab = () => selectedIndex < 0 ? null : pages[selectedIndex].Tab.AccessibilityObject;
        header.Controls.AddRange([viewport, back, forward]);
        Controls.AddRange([pageHost, header]);
        header.Height = LogicalToDeviceUnits(40);
        header.Paint += (_, e) =>
        {
            using var separator = new Pen(Theme.Edge);
            e.Graphics.DrawLine(separator, 0, header.Height - 1, header.Width, header.Height - 1);
        };
        header.Resize += (_, _) => LayoutTabs(revealSelection: true);
        DpiChangedAfterParent += (_, _) =>
        {
            header.Height = LogicalToDeviceUnits(40);
            LayoutTabs(revealSelection: true);
        };
        viewport.MouseWheel += (_, e) => ScrollTabs(-Math.Sign(e.Delta) * LogicalToDeviceUnits(82));
    }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int SelectedIndex
    {
        get => selectedIndex;
        set
        {
            if ((uint)value >= (uint)pages.Count || value == selectedIndex) return;
            var previous = SelectedPage;
            selectedIndex = value;
            var (page, tab) = pages[value];
            pageHost.SuspendLayout();
            try
            {
                page.BringToFront();
                page.Show();
                previous?.Hide();
            }
            finally { pageHost.ResumeLayout(true); }
            foreach (var (_, item) in pages)
            {
                item.Selected = item == tab;
                item.TabStop = item == tab;
                Theme.RefreshColors(item);
                item.AccessibleDescription = item == tab ? selectedDescription : null;
            }
            LayoutTabs(revealSelection: true);
            tab.NotifySelection();
        }
    }

    internal Panel? SelectedPage => selectedIndex < 0 ? null : pages[selectedIndex].Content;

    internal void SelectPage(Panel page) => SelectedIndex = pages.FindIndex(entry => entry.Content == page);

    internal void AddPage(Panel page)
    {
        var button = new TabButton { Text = page.Text };
        button.WithColors(foreground: () => button.Selected ? Theme.Gold : Theme.Ink);
        button.Click += (_, _) => SelectPage(page);
        button.AutoSize = false;
        button.MinimumSize = Size.Empty;
        button.Padding = new Padding(LogicalToDeviceUnits(7), 0, LogicalToDeviceUnits(5), 0);
        button.AccessibleRole = AccessibleRole.PageTab;
        button.TabStop = false;
        Theme.Describe(button, page.Text);
        button.GotFocus += (_, _) => Reveal(button);
        page.Dock = DockStyle.Fill;
        page.Hide();
        pages.Add((page, button));
        viewport.Controls.Add(button);
        pageHost.Controls.Add(page);
        if (selectedIndex < 0) SelectedIndex = 0;
        else LayoutTabs(revealSelection: true);
    }

    internal void RemovePage(Panel page)
    {
        var index = pages.FindIndex(entry => entry.Content == page);
        if (index < 0) return;
        var selected = SelectedPage;
        pages[index].Tab.Dispose();
        pageHost.Controls.Remove(page);
        pages.RemoveAt(index);
        if (selected == page)
        {
            selectedIndex = -1;
            if (pages.Count > 0) SelectedIndex = Math.Min(index, pages.Count - 1);
        }
        else if (index < selectedIndex) selectedIndex--;
        LayoutTabs(revealSelection: true);
    }

    protected override bool ProcessCmdKey(ref System.Windows.Forms.Message message, Keys keys)
    {
        var inHeader = header.ContainsFocus;
        if (pages.Count == 0 || selectedIndex < 0) return base.ProcessCmdKey(ref message, keys);
        var next = keys switch
        {
            (Keys.Control | Keys.Tab) or (Keys.Control | Keys.PageDown) => (selectedIndex + 1) % pages.Count,
            (Keys.Control | Keys.Shift | Keys.Tab) or (Keys.Control | Keys.PageUp) => (selectedIndex + pages.Count - 1) % pages.Count,
            Keys.Left when inHeader => Math.Max(0, selectedIndex - 1),
            Keys.Right when inHeader => Math.Min(pages.Count - 1, selectedIndex + 1),
            Keys.Home when inHeader => 0,
            Keys.End when inHeader => pages.Count - 1,
            _ => -1
        };
        if (next < 0) return base.ProcessCmdKey(ref message, keys);
        SelectedIndex = next;
        var (page, tab) = pages[next];
        if (inHeader || !page.SelectNextControl(null, true, true, true, false)) tab.Focus();
        return true;
    }

    private void ScrollTabs(int direction)
    {
        var next = Math.Clamp(offset + direction, 0, scrollEnd);
        if (next == offset) return;
        offset = next;
        LayoutTabs(revealSelection: false);
    }

    private void Reveal(FluentButton button)
    {
        if (button.Left < 0) ScrollTabs(button.Left);
        else if (button.Right > viewport.Width) ScrollTabs(button.Right - viewport.Width);
    }

    private sealed class TabButton : FluentButton
    {
        internal void NotifySelection()
        {
            if (IsHandleCreated) AccessibilityNotifyClients(AccessibleEvents.Selection, -1);
        }

        protected override AccessibleObject CreateAccessibilityInstance() => new TabAccessibleObject(this);

        private sealed class TabAccessibleObject(TabButton owner) : ControlAccessibleObject(owner)
        {
            public override AccessibleStates State => base.State | AccessibleStates.Selectable |
                (owner.Selected ? AccessibleStates.Selected : AccessibleStates.None);

            public override string? DefaultAction => owner.AccessibleDefaultActionDescription;

            public override void DoDefaultAction() => owner.PerformClick();

            public override void Select(AccessibleSelection flags)
            {
                if ((flags & (AccessibleSelection.TakeSelection | AccessibleSelection.AddSelection)) != 0)
                    owner.PerformClick();
                if ((flags & AccessibleSelection.TakeFocus) != 0) owner.Focus();
            }
        }
    }

    private sealed class TabHeader : AmberContentPanel
    {
        internal Func<AccessibleObject?>? GetSelectedTab;
        protected override AccessibleObject CreateAccessibilityInstance() => new HeaderAccessibleObject(this);

        private sealed class HeaderAccessibleObject(TabHeader owner) : ControlAccessibleObject(owner)
        {
            public override AccessibleObject? GetSelected() => owner.GetSelectedTab?.Invoke();
        }
    }

    private void LayoutTabs(bool revealSelection)
    {
        if (header.Width < 1) return;
        var inset = LogicalToDeviceUnits(6);
        var arrow = LogicalToDeviceUnits(25);
        var gap = LogicalToDeviceUnits(3);
        var height = LogicalToDeviceUnits(29);
        var widths = pages.Select(item => Math.Clamp(
            TextRenderer.MeasureText(item.Tab.Text, item.Tab.Font, Size.Empty, TextFormatFlags.NoPadding).Width +
                LogicalToDeviceUnits(18), LogicalToDeviceUnits(42), LogicalToDeviceUnits(142))).ToArray();
        var span = widths.Sum() + Math.Max(0, widths.Length - 1) * gap;
        var overflow = span > header.Width - inset * 2;
        var viewportWidth = Math.Max(1, header.Width - inset * 2 - (overflow ? arrow * 2 : 0));
        scrollEnd = Math.Max(0, span - viewportWidth);
        offset = Math.Min(offset, scrollEnd);
        if (revealSelection && selectedIndex >= 0)
        {
            var left = widths.Take(selectedIndex).Sum() + selectedIndex * gap;
            offset = Math.Clamp(offset, Math.Max(0, left + widths[selectedIndex] - viewportWidth),
                Math.Max(left, left + widths[selectedIndex] - viewportWidth));
        }
        back.Visible = forward.Visible = overflow;
        back.Enabled = offset > 0;
        forward.Enabled = offset < scrollEnd;
        back.SetBounds(header.Width - inset - arrow * 2, inset, arrow, height);
        forward.SetBounds(header.Width - inset - arrow, inset, arrow, height);
        viewport.SetBounds(inset, 0, viewportWidth, header.Height - 1);
        var x = -offset;
        for (var i = 0; i < pages.Count; i++)
        {
            pages[i].Tab.SetBounds(x, inset - 1, widths[i], height);
            x += widths[i] + gap;
        }
    }
}
