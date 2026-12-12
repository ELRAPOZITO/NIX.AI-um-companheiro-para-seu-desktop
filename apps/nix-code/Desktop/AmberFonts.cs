using System.Drawing.Text;
using System.Runtime.InteropServices;

namespace NixCode;

internal static class AmberFonts
{
    // O GDI+ usa a coleção para desenho próprio. O registro privado atende
    // aos controles nativos e ao TextRenderer na mesma sessão do aplicativo.
    private static readonly PrivateFontCollection fonts = new();
    private static readonly FontFamily? Fredoka = Load();

    internal static Font Create(string fallback, float size, FontStyle style = FontStyle.Regular) =>
        Fredoka is { } family && family.IsStyleAvailable(style)
            ? new Font(family, size, style)
            : new Font(fallback, size, style);

    private static FontFamily? Load()
    {
        var directory = Path.Combine(AppContext.BaseDirectory, "Amber", "Fonts");
        var regular = Path.Combine(directory, "Fredoka-Regular.ttf");
        var bold = Path.Combine(directory, "Fredoka-Bold.ttf");
        if (!File.Exists(regular) || !File.Exists(bold)) return null;

        const uint privateFont = 0x10; // FR_PRIVATE
        var registered = new List<string>();
        try
        {
            foreach (var path in new[] { regular, bold })
            {
                if (AddFontResourceEx(path, privateFont, IntPtr.Zero) == 0) return null;
                registered.Add(path);
                fonts.AddFontFile(path);
            }

            var family = fonts.Families.FirstOrDefault(item => item.Name == "Fredoka");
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
