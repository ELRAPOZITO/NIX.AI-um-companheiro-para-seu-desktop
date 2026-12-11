using System.Text.RegularExpressions;

namespace NixCode;

internal sealed partial class ConversationSurface : Panel
{
    private readonly Panel viewport = new() { Dock = DockStyle.Fill, AutoScroll = true, BackColor = Theme.Canvas };
    private readonly Panel stack = new() { Dock = DockStyle.Top, BackColor = Theme.Canvas };
    private readonly RichTextBox history = MessageBody();
    private readonly RichTextBox reply = MessageBody();
    private readonly Label replyName = Theme.Label("NIX");
    private readonly Label prompt = Theme.Label("");
    private readonly RoundedSurface bubble = new() { Fill = Theme.Control };
    private Control? face;
    private bool hasHistory;
    private bool arranging;
    private (int Width, int Height) historyLayout;
    private (int Width, int Height) replyLayout;
    private string userText = "";
    private string responseText = "";
    private string preview = "";
    private long previewAt;

    public ConversationSurface()
    {
        Dock = DockStyle.Fill;
        BackColor = Theme.Canvas;
        viewport.Controls.Add(stack);
        Controls.Add(viewport);
        prompt.AutoSize = false;
        prompt.UseMnemonic = false;
        replyName.UseMnemonic = false;
        prompt.Margin = Padding.Empty;
        bubble.Controls.Add(prompt);
        stack.Controls.AddRange([history, bubble, replyName, reply]);
        replyName.ForeColor = Theme.Gold;
        replyName.Font = Theme.Semibold;
        viewport.Resize += (_, _) => Arrange();
        history.ContentsResized += (_, e) => RememberHeight(history, e.NewRectangle.Height, ref historyLayout);
        reply.ContentsResized += (_, e) => RememberHeight(reply, e.NewRectangle.Height, ref replyLayout);
        history.LinkClicked += (_, e) => Open(e.LinkText);
        reply.LinkClicked += (_, e) => Open(e.LinkText);
    }

    public void AttachFace(Control value)
    {
        face = value;
        value.Dock = DockStyle.None;
        stack.Controls.Add(value);
        Arrange();
    }

    public void Show(IReadOnlyList<Message> messages, string userName)
    {
        var newest = -1;
        for (var i = messages.Count - 1; i >= 0; i--)
        {
            if (messages[i].Role != "user") continue;
            newest = i;
            break;
        }
        history.Clear();
        var older = newest < 0 ? messages.Count : newest;
        for (var i = 0; i < older; i++)
        {
            var item = messages[i];
            Add(history, item.Role == "user" ? userName : "NIX", Theme.Semibold, Theme.Gold);
            Add(history, "\n", Theme.Sans, Theme.Ink);
            Markdown(history, item.Content);
            Add(history, "\n\n", Theme.Sans, Theme.Ink);
        }
        hasHistory = older > 0;
        userText = newest < 0 ? "" : messages[newest].Content;
        prompt.Text = userText;
        SetReply(newest < 0 ? "" : string.Join("\n\n", messages.Skip(newest + 1)
            .Where(item => item.Role == "assistant").Select(item => item.Content)), true);
        if (userText.Length == 0) viewport.AutoScrollPosition = Point.Empty;
        else if (responseText.Length == 0) viewport.ScrollControlIntoView(bubble);
        else ScrollToResponse();
    }

    public void ShowNotice(string message) => SetReply(message, true);

    public void Stream(string value)
    {
        if (preview == value) return;
        preview = value;
        var tick = Environment.TickCount64;
        if (value.Length > 0 && responseText.Length > 0 && tick - previewAt < 42) return;
        previewAt = tick;
        SetReply(value, false);
        ScrollToResponse();
    }

    private void SetReply(string value, bool completed)
    {
        if (completed) preview = "";
        replyName.Text = completed ? "NIX" : "NIX…";
        responseText = value;
        reply.Clear();
        if (completed) Markdown(reply, value);
        else Add(reply, value, Theme.Sans, Theme.Ink);
        Arrange();
    }

    private void ScrollToResponse()
    {
        if (reply.Visible) viewport.ScrollControlIntoView(replyName);
    }

    private void Arrange()
    {
        if (arranging || face is null || viewport.ClientSize.Width < 160) return;
        arranging = true;
        try
        {
            var w = viewport.ClientSize.Width - SystemInformation.VerticalScrollBarWidth - 4;
            var y = 4;
            history.Visible = hasHistory;
            if (hasHistory)
            {
                history.SetBounds(8, y, w - 16, TextHeight(history.Text, w - 16, historyLayout));
                y += history.Height + 18;
            }
            bubble.Visible = userText.Length > 0;
            if (bubble.Visible)
            {
                var max = Math.Max(130, (int)(w * 0.80));
                var width = Math.Clamp(TextRenderer.MeasureText(userText, Theme.Sans).Width + 32, 98, max);
                var words = Measure(userText, width - 26);
                bubble.SetBounds(w - width - 7, y, width, words + 22);
                prompt.SetBounds(13, 10, width - 26, words + 1);
                y += bubble.Height + 11;
            }
            var open = userText.Length == 0 && responseText.Length == 0 && !hasHistory;
            var h = open ? Math.Clamp(viewport.ClientSize.Height - 12, 174, 510) :
                Math.Clamp(viewport.ClientSize.Height / 2, 204, 268);
            face.SetBounds(0, y, w, h);
            y += face.Height + 9;
            reply.Visible = responseText.Length > 0;
            replyName.Visible = reply.Visible;
            if (reply.Visible)
            {
                replyName.SetBounds(10, y, w - 12, 23);
                reply.SetBounds(10, y + 29, w - 20, TextHeight(reply.Text, w - 20, replyLayout));
                y += 29 + reply.Height + 8;
            }
            stack.Height = y;
            viewport.AutoScrollMinSize = new Size(0, y + 1);
        }
        finally { arranging = false; }
    }

    private void RememberHeight(RichTextBox view, int height, ref (int Width, int Height) last)
    {
        var metrics = (view.ClientSize.Width, height);
        if (metrics.Item1 < 60 || metrics.height < 6 || metrics == last) return;
        last = metrics;
        if (arranging && IsHandleCreated) BeginInvoke(Arrange);
        else Arrange();
    }

    private static int TextHeight(string text, int width, (int Width, int Height) native) =>
        Math.Max(native.Width == width ? native.Height + 12 : 0,
            Math.Max(27, Measure(text, width - 14) + 28 + text.Count(c => c == '\n') * 4));

    private static int Measure(string text, int width) => TextRenderer.MeasureText(
        text, Theme.Sans, new Size(Math.Max(60, width), 100_000),
        TextFormatFlags.WordBreak | TextFormatFlags.NoPadding | TextFormatFlags.TextBoxControl).Height;

    private static RichTextBox MessageBody()
    {
        var view = Theme.TextPanel();
        view.Dock = DockStyle.None;
        view.ScrollBars = RichTextBoxScrollBars.None;
        view.Font = Theme.Sans;
        view.DetectUrls = true;
        view.TabStop = false;
        return view;
    }

    private static void Markdown(RichTextBox control, string value)
    {
        var code = false;
        foreach (var line in value.ReplaceLineEndings("\n").Split('\n'))
        {
            var trim = line.TrimStart();
            if (trim.StartsWith("\u0060\u0060\u0060", StringComparison.Ordinal)) { code = !code; continue; }
            if (code)
            {
                Add(control, line + "\n", Theme.Code, Theme.Ink, Theme.Control);
                continue;
            }
            var heading = trim.Length > 2 && trim[0] == '#' && trim.TrimStart('#').StartsWith(' ');
            var shown = heading ? trim.TrimStart('#').TrimStart() : line;
            shown = MarkdownLink().Replace(shown, "$1 ($2)");
            var parts = shown.Split("**");
            for (var i = 0; i < parts.Length; i++)
                Add(control, parts[i], heading || i % 2 == 1 ? Theme.Semibold : Theme.Sans,
                    heading ? Theme.Gold : Theme.Ink);
            Add(control, "\n", Theme.Sans, Theme.Ink);
        }
    }

    private static void Add(RichTextBox box, string value, Font font, Color ink, Color? fill = null)
    {
        if (value.Length == 0) return;
        box.SelectionStart = box.TextLength;
        box.SelectionFont = font;
        box.SelectionColor = ink;
        box.SelectionBackColor = fill ?? Theme.Canvas;
        box.AppendText(value);
    }

    private static void Open(string? link)
    {
        if (Uri.TryCreate(link, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https")
            MainWindow.OpenLink(uri);
    }

    [GeneratedRegex(@"\[([^\]]{1,140})\]\((https?://[^\s)]+)\)", RegexOptions.CultureInvariant, 100)]
    private static partial Regex MarkdownLink();
}
