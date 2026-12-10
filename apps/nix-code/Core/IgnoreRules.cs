using System.Text;
using System.Text.RegularExpressions;

namespace NixCode;

internal static class IgnoreRules
{
    public static bool Matches(string root, string relative)
    {
        var parts = relative.Split(['/', '\\']);
        var ignored = false;
        var excludes = Path.Combine(root, ".git", "info", "exclude");
        if (Directory.Exists(Path.Combine(root, ".git")) &&
            !File.GetAttributes(Path.Combine(root, ".git")).HasFlag(FileAttributes.ReparsePoint) &&
            Directory.Exists(Path.Combine(root, ".git", "info")) &&
            !File.GetAttributes(Path.Combine(root, ".git", "info")).HasFlag(FileAttributes.ReparsePoint))
            Apply(excludes, string.Join('/', parts), ref ignored);
        var dir = root;
        for (var index = 0; index < parts.Length; index++)
        {
            Apply(Path.Combine(dir, ".gitignore"), string.Join('/', parts.Skip(index)), ref ignored);
            dir = Path.Combine(dir, parts[index]);
        }
        return ignored;
    }

    private static void Apply(string file, string target, ref bool ignored)
    {
        if (!File.Exists(file)) return;
        var info = new FileInfo(file);
        if (info.Length > 48_000 || info.Attributes.HasFlag(FileAttributes.ReparsePoint)) return;
        foreach (var line in File.ReadLines(file).Take(200))
        {
            var pattern = line.TrimEnd();
            if (pattern.Length == 0 || pattern.Length > 200 || pattern[0] == '#') continue;
            var negate = pattern[0] == '!';
            if (negate) pattern = pattern[1..];
            if (pattern.Length == 0) continue;
            if (pattern[0] == '\\' && pattern.Length > 1 && pattern[1] is '!' or '#') pattern = pattern[1..];
            var dir = pattern.EndsWith('/');
            pattern = pattern.TrimEnd('/');
            var anchored = pattern.Contains('/');
            pattern = pattern.TrimStart('/');
            var regex = Glob(pattern);
            try
            {
                if (Regex.IsMatch(target, (anchored ? "^" : "(?:^|/)") + regex + (dir ? "/" : "(?:/|$)"),
                    RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.NonBacktracking,
                    TimeSpan.FromMilliseconds(80))) ignored = !negate;
            }
            catch (ArgumentException) { }
            catch (RegexMatchTimeoutException) { }
        }
    }

    private static string Glob(string pattern)
    {
        var result = new StringBuilder();
        for (var index = 0; index < pattern.Length; index++)
        {
            var c = pattern[index];
            if (c == '*' && index + 1 < pattern.Length && pattern[index + 1] == '*')
            {
                index++;
                if (index + 1 < pattern.Length && pattern[index + 1] == '/')
                {
                    result.Append("(?:.*/)?");
                    index++;
                }
                else result.Append(".*");
            }
            else if (c == '*') result.Append("[^/]*");
            else if (c == '?') result.Append("[^/]");
            else result.Append(Regex.Escape(c.ToString()));
        }
        return result.ToString();
    }
}
