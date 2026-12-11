using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace NixCode;

internal static class DarkTitleBar
{
    private const int ImmersiveDarkMode = 20;
    private const int CornerPreference = 33;
    private const int CaptionColor = 35;
    private const int SystemBackdropType = 38;
    private const int MainWindow = 2;
    private const int TransientWindow = 3;
    private const int NoBackdrop = 1;

    public static bool Apply(IntPtr window, bool transient = false)
    {
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 17763)) return false;
        var dark = SystemInformation.HighContrast ? 0 : 1;
        Set(window, OperatingSystem.IsWindowsVersionAtLeast(10, 0, 18985) ? ImmersiveDarkMode : 19, dark);
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22621)) return false;
        var material = AllowsTransparency() ? (transient ? TransientWindow : MainWindow) : NoBackdrop;
        Set(window, CornerPreference, transient ? 3 : 2);
        var accepted = Set(window, SystemBackdropType, material) == 0 && material != NoBackdrop;
        if (!transient)
        {
            var color = Theme.Panel;
            Set(window, CaptionColor, accepted || Theme.HighContrast ? -1 : color.R | color.G << 8 | color.B << 16);
        }
        return accepted;
    }

    public static bool ExposeBand(IntPtr window, int height)
    {
        var enabled = Apply(window);
        var margins = new Margins { Top = enabled ? height : 0 };
        return DwmExtendFrameIntoClientArea(window, ref margins) == 0 && enabled;
    }

    public static bool ExposeMenu(IntPtr window)
    {
        var enabled = Apply(window, transient: true);
        var margins = new Margins { Left = enabled ? -1 : 0 };
        return DwmExtendFrameIntoClientArea(window, ref margins) == 0 && enabled;
    }

    public static void ClearGlass(Graphics graphics, Rectangle bounds)
    {
        var hdc = graphics.GetHdc();
        try
        {
            var rect = new NativeRect { Left = bounds.Left, Top = bounds.Top, Right = bounds.Right, Bottom = bounds.Bottom };
            FillRect(hdc, ref rect, GetStockObject(4));
        }
        finally { graphics.ReleaseHdc(hdc); }
    }

    private static bool AllowsTransparency()
    {
        if (SystemInformation.HighContrast) return false;
        try
        {
            return Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                "EnableTransparency", 1) is not 0;
        }
        catch (Exception ex) when (ex is UnauthorizedAccessException or System.Security.SecurityException)
        {
            return false;
        }
    }

    public static void Drag(IntPtr handle)
    {
        ReleaseCapture();
        SendMessage(handle, 0x00A1, 2, 0);
    }

    private static int Set(IntPtr handle, int attribute, int value) =>
        DwmSetWindowAttribute(handle, attribute, ref value, sizeof(int));

    [StructLayout(LayoutKind.Sequential)]
    private struct Margins { public int Left, Right, Top, Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    private struct NativeRect { public int Left, Top, Right, Bottom; }

    [DllImport("dwmapi")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);
    [DllImport("dwmapi")]
    private static extern int DwmExtendFrameIntoClientArea(IntPtr hwnd, ref Margins margins);
    [DllImport("gdi32")]
    private static extern IntPtr GetStockObject(int index);
    [DllImport("user32")]
    private static extern int FillRect(IntPtr hdc, ref NativeRect bounds, IntPtr brush);
    [DllImport("user32")]
    private static extern bool ReleaseCapture();
    [DllImport("user32", EntryPoint = "SendMessageW")]
    private static extern IntPtr SendMessage(IntPtr hwnd, uint msg, nint wParam, nint lParam);
}
