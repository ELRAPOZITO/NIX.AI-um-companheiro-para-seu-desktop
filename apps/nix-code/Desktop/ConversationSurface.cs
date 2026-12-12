namespace NixCode;

internal sealed class ConversationSurface : AmberContentPanel
{
    private readonly ScrollViewport viewport = new() { UseAmberContent = true };
    private readonly Panel stack = new AmberContentPanel();
    private readonly MarkdownBody history = new() { BackColor = Color.Transparent };
    private readonly MarkdownBody reply = new() { BackColor = Color.Transparent };
    private readonly Label replyName = Theme.Label("NIX");
    private readonly Label prompt = Theme.Label("");
    private readonly RoundedSurface bubble = new() { Fill = () => Theme.Pick(AmberTheme.UserMessage, SystemColors.Control), Radius = 13 };
    private Control? face;
    private bool hasHistory;
    private bool compact;
    private bool arranging;
    private bool arrangePending;
    private string userText = "";
    private string responseText = "";
    private string preview = "";
    private long previewAt;

    public ConversationSurface()
    {
        Dock = DockStyle.Fill;
        this.WithColors(() => Theme.Canvas);
        viewport.Attach(stack);
        Controls.Add(viewport);
        prompt.AutoSize = false;
        prompt.UseMnemonic = false;
        replyName.UseMnemonic = false;
        replyName.BackColor = Color.Transparent;
        prompt.Margin = Padding.Empty;
        prompt.BackColor = Color.Transparent;
        bubble.Controls.Add(prompt);
        stack.Controls.AddRange([history, bubble, replyName, reply]);
        replyName.WithColors(foreground: () => Theme.Gold);
        replyName.Font = Theme.Semibold;
        viewport.Resize += (_, _) => Arrange();
        history.MetricsChanged += QueueArrange;
        reply.MetricsChanged += QueueArrange;
    }

    public void SetCompact(bool value)
    {
        if (compact == value) return;
        compact = value;
        Arrange();
    }

    public void SetMode(bool ai) => history.Ai = reply.Ai = ai;
    public void SetLanguage(bool english) => history.English = reply.English = english;
    public void SetReducedMotion(bool reduce) => viewport.ReducedMotion = reduce;

    public void AttachFace(Control value)
    {
        face = value;
        value.Dock = DockStyle.None;
        stack.Controls.Add(value);
        Arrange();
    }

    public void Wheel(int delta) => viewport.Wheel(delta);
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal int ScrollOffset { get => viewport.Offset; set => viewport.ScrollTo(value); }

    public void Show(IReadOnlyList<Message> messages, string userName)
    {
        var newest = -1;
        for (var i = messages.Count - 1; i >= 0; i--)
        {
            if (messages[i].Role != "user") continue;
            newest = i;
            break;
        }
        history.Reset();
        var older = newest < 0 ? messages.Count : newest;
        for (var i = 0; i < older; i++)
        {
            var item = messages[i];
            history.AddTitle(item.Role == "user" ? userName : "NIX");
            if (item.Role == "user") history.AddPlainText(item.Content + "\n\n");
            else history.AddMarkdown(item.Content);
        }
        hasHistory = older > 0;
        var latest = newest < 0 ? "" : messages[newest].Content;
        var moveToTurn = latest != userText || responseText.Length == 0;
        userText = latest;
        prompt.Text = userText;
        SetReply(newest < 0 ? "" : string.Join("\n\n", messages.Skip(newest + 1)
            .Where(item => item.Role == "assistant").Select(item => item.Content)), true);
        if (userText.Length == 0) viewport.ScrollTo(0);
        else if (moveToTurn) viewport.Reveal(bubble);
    }

    public void ShowNotice(string message) => SetReply(message, true);

    public void Stream(string value)
    {
        if (preview == value) return;
        var tick = Environment.TickCount64;
        if (value.Length > 0 && responseText.Length > 0 && tick - previewAt < 42) return;
        preview = value;
        previewAt = tick;
        var before = viewport.Offset;
        var atTail = before + viewport.ViewHeight >= stack.Height - LogicalToDeviceUnits(22);
        SetReply(value, false);
        if (atTail && reply.Visible) viewport.ScrollTo(stack.Height - viewport.ViewHeight);
    }

    private void SetReply(string value, bool completed)
    {
        var wasStreaming = replyName.Text == "NIX…";
        replyName.Text = completed ? "NIX" : "NIX…";
        if (completed) preview = "";
        if (!completed && wasStreaming && value.StartsWith(responseText, StringComparison.Ordinal))
            reply.AddPlainText(value[responseText.Length..]);
        else
        {
            reply.Reset();
            if (completed) reply.AddMarkdown(value);
            else reply.AddPlainText(value);
        }
        responseText = value;
        Arrange();
    }

    private void Arrange()
    {
        if (arranging || face is null || viewport.ViewWidth < 150) return;
        arranging = true;
        try
        {
            var gutter = LogicalToDeviceUnits(viewport.ViewWidth < LogicalToDeviceUnits(540) ? 12 : 32);
            var w = viewport.ViewWidth - gutter * 2;
            var y = LogicalToDeviceUnits(14);
            if (!hasHistory && userText.Length > 0 && !compact)
                y += Math.Clamp((viewport.ViewHeight - LogicalToDeviceUnits(438)) / 2, 0, LogicalToDeviceUnits(128));
            history.Visible = hasHistory;
            if (hasHistory)
            {
                history.SetBounds(gutter, y, w, history.MeasureAndArrange(w));
                y += history.Height + LogicalToDeviceUnits(18);
            }
            var hasPrompt = userText.Length > 0;
            bubble.Visible = hasPrompt;
            if (hasPrompt)
            {
                var max = Math.Max(96, (int)(w * 0.77));
                var padding = LogicalToDeviceUnits(18);
                var width = Math.Clamp(TextRenderer.MeasureText(userText, Theme.Sans).Width + padding * 2, 96, max);
                var words = Measure(userText, width - padding * 2);
                bubble.SetBounds(gutter + w - width, y, width, words + LogicalToDeviceUnits(28));
                prompt.SetBounds(padding, LogicalToDeviceUnits(13), width - padding * 2, words + 2);
                y += bubble.Height + LogicalToDeviceUnits(8);
            }
            var open = userText.Length == 0 && responseText.Length == 0 && !hasHistory;
            var shortView = viewport.ViewHeight < LogicalToDeviceUnits(192);
            var h = shortView ? Math.Max(LogicalToDeviceUnits(96), viewport.ViewHeight - LogicalToDeviceUnits(open ? 14 : 0)) :
                open ? Math.Clamp(viewport.ViewHeight - LogicalToDeviceUnits(32), LogicalToDeviceUnits(176), LogicalToDeviceUnits(compact ? 260 : 363)) :
                viewport.ViewHeight < LogicalToDeviceUnits(425) ? LogicalToDeviceUnits(260) : LogicalToDeviceUnits(308);
            if (open)
            {
                var offset = (viewport.ViewHeight - h) / 2;
                y += Math.Clamp(offset, 0, LogicalToDeviceUnits(compact ? 39 : 148));
            }
            face.SetBounds(gutter, y, w, h);
            y += face.Height + (open && shortView ? 0 : LogicalToDeviceUnits(18));

            var hasReply = responseText.Length > 0;
            reply.Visible = hasReply;
            replyName.Visible = hasReply;
            if (hasReply)
            {
                var readingWidth = Math.Min(w, LogicalToDeviceUnits(780));
                replyName.SetBounds(gutter, y, readingWidth, LogicalToDeviceUnits(22));
                y += LogicalToDeviceUnits(32);
                reply.SetBounds(gutter, y, readingWidth, reply.MeasureAndArrange(readingWidth));
                y += reply.Height + LogicalToDeviceUnits(12);
            }
            viewport.SetExtent(y);
        }
        finally { arranging = false; }
    }

    private void QueueArrange()
    {
        if (arrangePending || !IsHandleCreated) return;
        arrangePending = true;
        BeginInvoke(() => { arrangePending = false; Arrange(); });
    }

    private static int Measure(string text, int width) => TextRenderer.MeasureText(
        text, Theme.Sans, new Size(Math.Max(32, width), 100_000),
        TextFormatFlags.WordBreak | TextFormatFlags.NoPadding | TextFormatFlags.TextBoxControl).Height;
}
