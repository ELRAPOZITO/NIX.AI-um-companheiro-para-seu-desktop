using System.Text;

namespace NixCode;

internal static class FileDiff
{
    public static string Render(Change change)
    {
        var before = (change.Before ?? "").ReplaceLineEndings("\n").Split('\n');
        var after = change.After.ReplaceLineEndings("\n").Split('\n');
        var first = 0;
        while (first < Math.Min(before.Length, after.Length) && before[first] == after[first]) first++;
        var end = 0;
        while (end < Math.Min(before.Length, after.Length) - first &&
               before[^(end + 1)] == after[^(end + 1)]) end++;
        var start = Math.Max(0, first - 3);
        var text = new StringBuilder($"--- {(change.Before is null ? "/dev/null" : change.Path)}\n+++ {change.Path}\n");
        if (first == before.Length && first == after.Length) return text.ToString();
        text.AppendLine($"@@ {first + 1} @@");
        for (var i = start; i < first; i++) text.Append("  ").AppendLine(before[i]);
        for (var i = first; i < before.Length - end; i++) text.Append("- ").AppendLine(before[i]);
        for (var i = first; i < after.Length - end; i++) text.Append("+ ").AppendLine(after[i]);
        for (var i = after.Length - end; i < Math.Min(after.Length, after.Length - end + 3); i++)
            text.Append("  ").AppendLine(after[i]);
        return text.ToString();
    }
}
