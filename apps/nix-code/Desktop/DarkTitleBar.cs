using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace NixCode;

internal static class DarkTitleBar
{
    private const int ImmersiveDarkMode = 20;
    private const int CornerPreference = 33;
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
        var transparency = !SystemInformation.HighContrast && Registry.GetValue(
            @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
            "EnableTransparency", 1) is not 0;
        Set(window, CornerPreference, transient ? 3 : 2);
        var material = transparency ? (transient ? TransientWindow : MainWindow) : NoBackdrop;
        return Set(window, SystemBackdropType, material) == 0 && transparency;
    }

    public static void Drag(IntPtr handle)
    {
        ReleaseCapture();
        SendMessage(handle, 0x00A1, 2, 0);
    }

    private static int Set(IntPtr handle, int attribute, int value) =>
        DwmSetWindowAttribute(handle, attribute, ref value, sizeof(int));

    [DllImport("dwmapi")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);
    [DllImport("user32")]
    private static extern bool ReleaseCapture();
    [DllImport("user32", EntryPoint = "SendMessageW")]
    private static extern IntPtr SendMessage(IntPtr hwnd, uint msg, nint wParam, nint lParam);
}
