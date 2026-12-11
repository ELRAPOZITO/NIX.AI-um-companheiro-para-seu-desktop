using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed class ScrollViewport : Panel, IMessageFilter
{
    private readonly Panel clip = new() { Dock = DockStyle.Fill, BackColor = Color.Transparent };
    private readonly ScrollIndicator indicator;
    private Control? content;
    private int extent;
    private int offset;
    private bool updating;
    private bool registered;
    private int wheelRemainder;

    public ScrollViewport()
    {
        Dock = DockStyle.Fill;
        indicator = new(this) { Dock = DockStyle.Right, Width = 13 };
        Controls.Add(clip);
        Controls.Add(indicator);
        clip.SizeChanged += (_, _) => UpdateView();
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        if (AmberTheme.IsOnSidebar(this)) AmberTheme.PaintSidebar(this, e.Graphics, e.ClipRectangle);
        else if (UseAmberContent) AmberTheme.PaintContent(this, e.Graphics, e.ClipRectangle);
        else base.OnPaintBackground(e);
    }

    public int ViewWidth => clip.ClientSize.Width;
    public int ViewHeight => clip.ClientSize.Height;
    public int Offset => offset;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool ReducedMotion { get; set; }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool UseAmberContent { get; init; }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int ScrollbarWidth { get; init; } = 13;
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int RestingThumbWidth { get; init; } = 3;
    private int Limit => Math.Max(0, extent - ViewHeight);

    public void Attach(Control view)
    {
        content = view;
        clip.Controls.Add(view);
        UpdateView();
    }

    public void SetExtent(int height)
    {
        extent = Math.Max(0, height);
        UpdateView();
    }

    public void ScrollTo(int top)
    {
        var next = Math.Clamp(top, 0, Limit);
        if (next == offset) return;
        offset = next;
        if (content is not null) content.Top = -offset;
        indicator.Reveal();
    }

    public void Reveal(Control view)
    {
        if (content is null) return;
        var bounds = view.Parent!.RectangleToScreen(view.Bounds);
        var top = clip.RectangleToClient(bounds).Top + offset;
        if (top < offset) ScrollTo(top);
        else if (top + Math.Min(view.Height, ViewHeight) > offset + ViewHeight)
            ScrollTo(top + Math.Min(view.Height, ViewHeight) - ViewHeight);
    }

    private void UpdateView()
    {
        if (updating || content is null) return;
        updating = true;
        try
        {
            if (IsHandleCreated) indicator.Width = this.LogicalToDeviceUnits(ScrollbarWidth);
            offset = Math.Min(offset, Limit);
            content.SetBounds(0, -offset, ViewWidth, extent);
            indicator.TabStop = Limit > 0;
            indicator.Invalidate();
        }
        finally { updating = false; }
    }

    public void Wheel(int delta)
    {
        wheelRemainder += delta;
        var steps = wheelRemainder / 120;
        wheelRemainder %= 120;
        var lines = SystemInformation.MouseWheelScrollLines;
        ScrollTo(offset - steps * (lines < 0 ? ViewHeight : lines * this.LogicalToDeviceUnits(17)));
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Application.AddMessageFilter(this);
        registered = true;
    }

    protected override void OnHandleDestroyed(EventArgs e)
    {
        if (registered) Application.RemoveMessageFilter(this);
        registered = false;
        base.OnHandleDestroyed(e);
    }

    public bool PreFilterMessage(ref System.Windows.Forms.Message message)
    {
        if (!Visible || Limit == 0) return false;
        var source = Control.FromChildHandle(message.HWnd);
        if (message.Msg == 0x020A && (source == this || source is not null && Contains(source)) &&
            RectangleToScreen(ClientRectangle).Contains(Cursor.Position) && FindForm() == Form.ActiveForm)
        {
            Wheel(unchecked((short)(message.WParam.ToInt64() >> 16)));
            return true;
        }
        if (message.Msg != 0x0100 || !ContainsFocus || source is TextBoxBase edit && !edit.ReadOnly)
            return false;
        var next = (Keys)message.WParam.ToInt32() switch
        {
            Keys.PageDown when ModifierKeys == Keys.None => offset + ViewHeight,
            Keys.PageUp when ModifierKeys == Keys.None => offset - ViewHeight,
            Keys.Home when ModifierKeys == Keys.Control => 0,
            Keys.End when ModifierKeys == Keys.Control => Limit,
            Keys.Up when indicator.Focused => offset - this.LogicalToDeviceUnits(25),
            Keys.Down when indicator.Focused => offset + this.LogicalToDeviceUnits(25),
            _ => offset
        };
        if (next == offset) return false;
        ScrollTo(next);
        return true;
    }

    private sealed class ScrollIndicator : Control
    {
        private readonly ScrollViewport owner;
        private readonly System.Windows.Forms.Timer animation = new() { Interval = 16 };
        private long visibleUntil;
        private int? drag;
        private float expansion;
        private bool inside;

        public ScrollIndicator(ScrollViewport owner)
        {
            this.owner = owner;
            AccessibleRole = AccessibleRole.ScrollBar;
            AccessibleName = "Rolagem vertical / Vertical scroll";
            TabStop = true;
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable, true);
            animation.Tick += (_, _) => Animate();
        }

        public void Reveal()
        {
            visibleUntil = Environment.TickCount64 + 680;
            animation.Start();
            Invalidate();
        }

        private void Animate()
        {
            var target = inside || drag.HasValue || Focused || Environment.TickCount64 < visibleUntil ? 1f : 0f;
            expansion = Theme.HighContrast || owner.ReducedMotion || !SystemInformation.IsMenuAnimationEnabled || target == expansion
                ? target : Math.Clamp(expansion + Math.Sign(target - expansion) * 0.20f, 0, 1);
            Invalidate();
            if (target == expansion && (target == 0f || inside || drag.HasValue || Focused)) animation.Stop();
        }

        private int ThumbHeight => Math.Clamp((int)((long)Height * owner.ViewHeight / Math.Max(1, owner.extent)),
            Math.Min(this.LogicalToDeviceUnits(32), Height), Height);
        private int ThumbTop => (int)((long)(Height - ThumbHeight) * owner.offset / Math.Max(1, owner.Limit));

        protected override void OnPaint(PaintEventArgs e)
        {
            if (owner.UseAmberContent) AmberTheme.PaintContent(this, e.Graphics, e.ClipRectangle);
            else Theme.PaintBehind(this, e.Graphics);
            if (owner.Limit == 0 || Height <= 2) return;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var width = Math.Max(2, this.LogicalToDeviceUnits(owner.RestingThumbWidth) +
                this.LogicalToDeviceUnits(8 - owner.RestingThumbWidth) * expansion);
            using var thumb = new GraphicsPath();
            thumb.AddRoundedRectangle(new RectangleF((Width - width) / 2f, ThumbTop + 1, width, ThumbHeight - 2),
                new SizeF(width / 2, width / 2));
            using var brush = new SolidBrush(Focused || drag.HasValue ? Theme.Gold : Theme.ScrollThumb);
            e.Graphics.FillPath(brush, thumb);
        }

        protected override void OnMouseEnter(EventArgs e) { base.OnMouseEnter(e); inside = true; Reveal(); }
        protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); inside = false; Reveal(); }
        protected override void OnGotFocus(EventArgs e) { base.OnGotFocus(e); Reveal(); }
        protected override void OnLostFocus(EventArgs e) { base.OnLostFocus(e); Reveal(); }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            if (e.Button != MouseButtons.Left) return;
            Focus();
            if (e.Y < ThumbTop || e.Y > ThumbTop + ThumbHeight)
            {
                owner.ScrollTo(owner.offset + (e.Y < ThumbTop ? -owner.ViewHeight : owner.ViewHeight));
                return;
            }
            drag = e.Y - ThumbTop;
            Capture = true;
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            if (drag is { } start) owner.ScrollTo((int)((long)(e.Y - start) * owner.Limit / Math.Max(1, Height - ThumbHeight)));
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            base.OnMouseUp(e);
            drag = null;
            Capture = false;
            Reveal();
        }

        protected override void OnMouseCaptureChanged(EventArgs e) { base.OnMouseCaptureChanged(e); if (!Capture) drag = null; }
        protected override bool IsInputKey(Keys data) => data is Keys.Up or Keys.Down || base.IsInputKey(data);
        protected override void Dispose(bool disposing) { if (disposing) animation.Dispose(); base.Dispose(disposing); }
    }
}
