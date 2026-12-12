using System.Globalization;
using System.Runtime.InteropServices;
using Markdig;
using Markdig.Syntax;
using Markdig.Syntax.Inlines;

namespace NixCode;

internal sealed class MarkdownBody : Panel
{
    private static readonly MarkdownPipeline Pipeline = new MarkdownPipelineBuilder().UseAutoLinks().Build();
    private readonly List<Section> sections = [];
    private readonly Dictionary<RichTextBox, List<TextLink>> linkTargets = [];
    private static readonly Font Emphasis = new(Theme.Sans, FontStyle.Italic);
    private static readonly Font StrongEmphasis = new(Theme.Sans, FontStyle.Bold | FontStyle.Italic);
    private static readonly Font LinkStyle = new(Theme.Sans, FontStyle.Underline);
    private readonly record struct TextLink(int Start, int Length, Uri Target);
    private sealed record Section(Control Container, RichTextBox Text, int Header, int Padding)
    {
        public int MeasuredWidth;
        public int MeasuredHeight;
    }

    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool English { get; set; }
    [System.ComponentModel.DesignerSerializationVisibility(System.ComponentModel.DesignerSerializationVisibility.Hidden)]
    internal bool Ai { get; set; }
    public event Action? MetricsChanged;

    private Color Ink => Theme.Pick(AmberTheme.ConversationInk(Ai), SystemColors.WindowText);
    private Color Muted => Theme.Pick(AmberTheme.ConversationMuted(Ai), SystemColors.WindowText);
    private Color Accent => Theme.Pick(AmberTheme.ConversationAccent(Ai), SystemColors.Highlight);
    private Color InlineCodeFill => Theme.Pick(AmberTheme.ConversationCodeFill(Ai), SystemColors.Control);

    public void Reset()
    {
        while (Controls.Count > 0) Controls[0].Dispose();
        sections.Clear();
        linkTargets.Clear();
    }

    public void AddTitle(string value)
    {
        var view = Paragraphs();
        Append(view, value + "\n", Theme.Semibold, Accent);
    }

    public void AddPlainText(string value) => Append(Paragraphs(), value, Theme.Sans, Ink);

    public void AddMarkdown(string value)
    {
        if (value.Length == 0) return;
        foreach (var block in Markdown.Parse(value, Pipeline)) DrawBlock(block);
    }

    public int MeasureAndArrange(int width)
    {
        var top = 0;
        foreach (var section in sections)
        {
            var pad = LogicalToDeviceUnits(section.Padding);
            var header = LogicalToDeviceUnits(section.Header);
            var textWidth = Math.Max(16, width - pad * 2);
            var estimate = Estimate(section.Text, textWidth);
            var textHeight = section.MeasuredWidth == textWidth ? Math.Max(estimate, section.MeasuredHeight + 5) : estimate;
            section.Container.SetBounds(0, top, width, textHeight + header + pad * 2);
            if (header > 0) section.Text.SetBounds(pad, header + pad, textWidth, textHeight);
            top += section.Container.Height + LogicalToDeviceUnits(header > 0 ? 12 : 8);
        }
        return top;
    }

    private static int Estimate(RichTextBox box, int width)
    {
        var result = TextRenderer.MeasureText(box.Text, box.Font, new Size(Math.Max(16, width - 9), 1_000_000),
            TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl | TextFormatFlags.NoPadding);
        return Math.Max(box.Font.Height + 6, result.Height + 8);
    }

    private RichTextBox Paragraphs()
    {
        if (sections.LastOrDefault() is { Header: 0 } previous) return previous.Text;
        var view = TextView(() => Theme.Canvas);
        AddSection(new Section(view, view, 0, 0));
        return view;
    }

    private void AddSection(Section section)
    {
        sections.Add(section);
        section.Text.ContentsResized += (_, e) =>
        {
            var (width, height) = (section.Text.ClientSize.Width, e.NewRectangle.Height);
            if (width < 16 || height < 6 || width == section.MeasuredWidth && height == section.MeasuredHeight) return;
            section.MeasuredWidth = width;
            section.MeasuredHeight = height;
            MetricsChanged?.Invoke();
        };
        Controls.Add(section.Container);
    }

    private void DrawBlock(Block block, string prefix = "", int depth = 0)
    {
        if (block is CodeBlock code)
        {
            var language = code is FencedCodeBlock fence ? fence.Info : null;
            DrawCode(code.Lines.ToString(), language);
            return;
        }
        if (block is ListBlock list)
        {
            var index = int.TryParse(list.OrderedStart, NumberStyles.None, CultureInfo.InvariantCulture, out var first) ? first : 1;
            foreach (var child in list.OfType<ListItemBlock>())
            {
                var lead = new string(' ', depth * 4) + (list.IsOrdered ? $"{index++}.  " : "•  ");
                foreach (var item in child)
                {
                    DrawBlock(item, item is ListBlock ? "" : lead, item is ListBlock ? depth + 1 : depth);
                    lead = new string(' ', depth * 4 + 3);
                }
            }
            return;
        }
        if (block is QuoteBlock quote)
        {
            foreach (var child in quote) DrawBlock(child, "│  " + prefix, depth);
            return;
        }
        if (block is ThematicBreakBlock)
        {
            Append(Paragraphs(), "────────\n", Theme.Sans, Muted);
            return;
        }
        if (block is not LeafBlock { Inline: { } inline }) return;
        var heading = block is HeadingBlock;
        var font = block is HeadingBlock { Level: 1 or 2 } ? Theme.Subtitle : heading ? Theme.Semibold : Theme.Sans;
        var ink = heading ? Accent : Ink;
        var view = Paragraphs();
        Append(view, prefix, Theme.Sans, Muted);
        DrawInline(view, inline, font, ink);
        Append(view, prefix.Length > 0 ? "\n" : "\n\n", Theme.Sans, Ink);
    }

    private void DrawInline(RichTextBox view, Inline node, Font font, Color color)
    {
        switch (node)
        {
            case LiteralInline literal:
                Append(view, literal.Content.ToString(), font, color);
                break;
            case CodeInline code:
                Append(view, code.Content, Theme.Code, Accent, InlineCodeFill);
                break;
            case LineBreakInline line:
                Append(view, line.IsHard ? "\n" : " ", font, color);
                break;
            case AutolinkInline automatic when !automatic.IsEmail:
                AddLink(view, Uri.TryCreate(automatic.Url, UriKind.Absolute, out var destination) ? destination : null,
                    () => Append(view, automatic.Url, LinkStyle, Theme.Online));
                break;
            case LinkInline link when !link.IsImage:
                AddLink(view, Uri.TryCreate(link.Url, UriKind.Absolute, out var target) ? target : null,
                    () => DrawChildren(view, link, LinkStyle, Theme.Online));
                break;
            case EmphasisInline emphasis:
                var strong = emphasis.DelimiterCount == 2;
                var emphasisFont = strong ? (font.Italic ? StrongEmphasis : Theme.Semibold)
                    : (font.Bold ? StrongEmphasis : Emphasis);
                DrawChildren(view, emphasis, emphasisFont, color);
                break;
            case HtmlEntityInline entity:
                Append(view, entity.Transcoded.ToString(), font, color);
                break;
            case ContainerInline children:
                DrawChildren(view, children, font, color);
                break;
        }
    }

    private void DrawChildren(RichTextBox view, ContainerInline container, Font font, Color color)
    {
        foreach (var child in container) DrawInline(view, child, font, color);
    }

    private void AddLink(RichTextBox view, Uri? uri, Action write)
    {
        var first = view.TextLength;
        write();
        if (uri?.Scheme is not ("http" or "https") || view.TextLength <= first) return;
        if (!linkTargets.TryGetValue(view, out var links))
        {
            links = [];
            linkTargets.Add(view, links);
            var menu = Theme.Menu();
            view.ContextMenuStrip = menu;
            view.Disposed += (_, _) => menu.Dispose();
            menu.Opening += (_, _) =>
            {
                menu.Items.Clear();
                foreach (var item in links)
                {
                    var label = view.Text.Substring(item.Start, item.Length);
                    menu.Items.Add(label, null, (_, _) => MainWindow.OpenLink(item.Target));
                }
            };
            TextLink pressed = default;
            view.MouseMove += (_, e) => view.Cursor = LinkAt(e.Location).Target is null ? Cursors.IBeam : Cursors.Hand;
            view.MouseDown += (_, e) => pressed = e.Button == MouseButtons.Left ? LinkAt(e.Location) : default;
            view.MouseUp += (_, e) =>
            {
                var release = LinkAt(e.Location);
                if (e.Button == MouseButtons.Left && view.SelectionLength == 0 && pressed == release && release.Target is { } url)
                    MainWindow.OpenLink(url);
                pressed = default;
            };

            TextLink LinkAt(Point point)
            {
                var index = view.GetCharIndexFromPosition(point);
                var candidate = links.FirstOrDefault(item => index >= item.Start && index < item.Start + item.Length);
                if (candidate.Target is null) return default;
                var origin = view.GetPositionFromCharIndex(index);
                var next = view.GetPositionFromCharIndex(index + 1);
                var measured = TextRenderer.MeasureText(view.Text.Substring(index, 1), LinkStyle, Size.Empty, TextFormatFlags.NoPadding);
                var right = next.Y == origin.Y && next.X > origin.X ? next.X : origin.X + measured.Width;
                return point.X >= origin.X && point.X < right && point.Y >= origin.Y &&
                    point.Y < origin.Y + measured.Height ? candidate : default;
            }
        }
        links.Add(new(first, view.TextLength - first, uri));
    }

    private void DrawCode(string code, string? language)
    {
        var panel = new RoundedSurface { Fill = () => Theme.Control, Radius = 10 };
        var toolbar = new Panel { Dock = DockStyle.Top, Height = LogicalToDeviceUnits(34) }.WithColors(() => Theme.Control);
        var format = Theme.Label(string.IsNullOrWhiteSpace(language) ? (English ? "Code" : "Código") : language, true);
        format.AutoEllipsis = true;
        format.MaximumSize = new Size(LogicalToDeviceUnits(165), 0);
        format.Location = new Point(LogicalToDeviceUnits(10), LogicalToDeviceUnits(9));
        var copy = Theme.Button(English ? "Copy" : "Copiar", () => { }, icon: FluentIcon.Copy);
        copy.AccessibleName = English ? "Copy code block" : "Copiar bloco de código";
        copy.Dock = DockStyle.Right;
        copy.Width = LogicalToDeviceUnits(111);
        copy.AutoSize = false;
        copy.Click += (_, _) =>
        {
            if (code.Length == 0) return;
            try
            {
                Clipboard.SetText(code);
                copy.Text = English ? "Copied" : "Copiado";
            }
            catch (ExternalException)
            {
                copy.Text = English ? "Retry" : "Tentar novamente";
            }
        };
        toolbar.Controls.Add(format);
        toolbar.Controls.Add(copy);
        var view = TextView(() => Theme.Control);
        view.Font = Theme.Code;
        view.Text = code;
        panel.Controls.Add(view);
        panel.Controls.Add(toolbar);
        AddSection(new Section(panel, view, 34, 9));
    }

    private RichTextBox TextView(Func<Color> background) => new RichTextBox
    {
        BorderStyle = BorderStyle.None, ForeColor = Ink, Font = Theme.Sans,
        ReadOnly = true, DetectUrls = false, ScrollBars = RichTextBoxScrollBars.None, WordWrap = true
    }.WithColors(background);

    private static void Append(RichTextBox box, string text, Font font, Color ink, Color? fill = null)
    {
        if (text.Length == 0) return;
        box.SelectionStart = box.TextLength;
        box.SelectionFont = font;
        box.SelectionColor = ink;
        box.SelectionBackColor = fill ?? Color.Empty;
        box.AppendText(text);
    }
}
