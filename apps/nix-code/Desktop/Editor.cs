using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

namespace NixCode;

internal sealed partial class CodeEditor : UserControl
{
    [DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public RichTextBox Box { get; } = Theme.TextPanel(code: true);
    private readonly Panel numbers = new Panel { Width = 48, Dock = DockStyle.Left }.WithColors(() => Theme.Panel);

    public CodeEditor(string text)
    {
        Dock = DockStyle.Fill;
        Box.ReadOnly = false;
        Box.AcceptsTab = true;
        Box.Text = text;
        Controls.Add(Box);
        Controls.Add(numbers);
        numbers.Paint += PaintNumbers;
        Box.VScroll += (_, _) => numbers.Invalidate();
        Box.TextChanged += (_, _) => numbers.Invalidate();
        Box.Resize += (_, _) => numbers.Invalidate();
    }

    public void Highlight()
    {
        if (Box.TextLength > 36_000) return;
        var start = Box.SelectionStart;
        var length = Box.SelectionLength;
        SendMessage(Box.Handle, 0x000B, IntPtr.Zero, IntPtr.Zero);
        try
        {
            Box.SelectAll();
            Box.SelectionColor = Theme.Ink;
            foreach (Match match in Tokens().Matches(Box.Text))
            {
                Box.Select(match.Index, match.Length);
                Box.SelectionColor = match.Value[0] switch
                {
                    '"' or '\'' => Color.FromArgb(169, 204, 153),
                    '/' or '#' => Color.FromArgb(147, 156, 162),
                    >= '0' and <= '9' => Color.FromArgb(197, 177, 236),
                    _ => Theme.Gold
                };
            }
            Box.Select(start, length);
        }
        finally
        {
            SendMessage(Box.Handle, 0x000B, new IntPtr(1), IntPtr.Zero);
            Box.Invalidate();
        }
    }

    private void PaintNumbers(object? sender, PaintEventArgs e)
    {
        var offset = Box.GetCharIndexFromPosition(new Point(0, 0));
        var first = Math.Max(0, Box.GetLineFromCharIndex(offset));
        for (var i = first; ; i++)
        {
            var index = Box.GetFirstCharIndexFromLine(i);
            if (index < 0) break;
            var location = Box.GetPositionFromCharIndex(index);
            if (location.Y > numbers.Height) break;
            TextRenderer.DrawText(e.Graphics, (i + 1).ToString(), Theme.Code,
                new Rectangle(0, location.Y, 39, Box.Font.Height), Theme.Muted,
                TextFormatFlags.Right | TextFormatFlags.NoPadding);
        }
    }

    [GeneratedRegex("""//.*|#[^\r\n]*|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|\b(?:class|public|private|const|let|var|function|return|if|else|for|foreach|while|import|using|def|true|false|null|await|async|new|try|catch|throw)\b|\b\d+(?:\.\d+)?\b""",
        RegexOptions.CultureInvariant, 200)]
    private static partial Regex Tokens();

    [DllImport("user32")]
    private static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
}
