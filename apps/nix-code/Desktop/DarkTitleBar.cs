using System.Runtime.InteropServices;

namespace NixCode;

internal static class DarkTitleBar
{
    public static void Apply(IntPtr window)
    {
        var enabled = 1;
        if (OperatingSystem.IsWindowsVersionAtLeast(10, 0, 17763))
            DwmSetWindowAttribute(window, OperatingSystem.IsWindowsVersionAtLeast(10, 0, 18985) ? 20 : 19,
                ref enabled, sizeof(int));
    }

    [DllImport("dwmapi")]
    private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
}
