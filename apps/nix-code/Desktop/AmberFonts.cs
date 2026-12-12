using System.Drawing.Text;
using System.Runtime.InteropServices;

namespace NixCode;

internal static class AmberFonts
{
    // O GDI+ usa a coleção para desenho próprio. O registro privado atende
    // aos controles nativos e ao TextRenderer na mesma sessão do aplicativo.
    private static readonly PrivateFontCollection fonts = new();
    private static readonly FontFamily? Fredoka = Load("Fredoka", "Fredoka-Regular.ttf", "Fredoka-Bold.ttf");
    private static readonly FontFamily? FredokaLight = Load("Fredoka Light", "Fredoka-Light.ttf");

    internal static Font Create(string fallback, float size, FontStyle style = FontStyle.Regular) =>
        Fredoka is { } family && family.IsStyleAvailable(style)
            ? new Font(family, size, style)
            : new Font(fallback, size, style);

    internal static Font CreateLight(Font fallback, float size) =>
        new(FredokaLight ?? fallback.FontFamily, size, FontStyle.Regular);

    private static FontFamily? Load(string familyName, params string[] files)
    {
        var directory = Path.Combine(AppContext.BaseDirectory, "Amber", "Fonts");
        var paths = files.Select(file => Path.Combine(directory, file)).ToArray();
        if (!paths.All(File.Exists)) return null;

        const uint privateFont = 0x10; // FR_PRIVATE
        var registered = new List<string>();
        try
        {
            foreach (var path in paths)
            {
                if (AddFontResourceEx(path, privateFont, IntPtr.Zero) == 0) return null;
                registered.Add(path);
                fonts.AddFontFile(path);
            }

            var family = fonts.Families.FirstOrDefault(item => item.Name == familyName);
            if (family is null) return null;
            registered.Clear(); // O Windows libera os registros privados ao encerrar o processo.
            return family;
        }
        catch (Exception error) when (error is ArgumentException or ExternalException)
        {
            return null;
        }
        finally
        {
            foreach (var path in registered) RemoveFontResourceEx(path, privateFont, IntPtr.Zero);
        }
    }

    [DllImport("gdi32.dll", EntryPoint = "AddFontResourceExW", CharSet = CharSet.Unicode)]
    private static extern int AddFontResourceEx(string file, uint flags, IntPtr reserved);

    [DllImport("gdi32.dll", EntryPoint = "RemoveFontResourceExW", CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool RemoveFontResourceEx(string file, uint flags, IntPtr reserved);
}
