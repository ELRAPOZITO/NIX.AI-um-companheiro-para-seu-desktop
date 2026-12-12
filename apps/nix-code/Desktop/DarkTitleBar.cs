using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace NixCode;

internal enum MenuMaterial { Cocoa, TintedAcrylic, SystemAcrylic }

internal static class DarkTitleBar
{
    private const int ImmersiveDarkMode = 20;
    private const int CornerPreference = 33;
    private const int CaptionColor = 35;
    private const int SystemBackdropType = 38;
    private const int MainWindow = 2;
    private const int TransientWindow = 3;
    private const int NoBackdrop = 1;
    private const int WindowAccentPolicy = 19;
    private const int AcrylicBlur = 4;
    private const uint GetClientAreaAnimation = 0x1042;

    internal static bool AllowsClientAnimation =>
        SystemParametersInfo(GetClientAreaAnimation, 0, out var enabled, 0) && enabled != 0;
    private static readonly Lazy<SetCompositionAttribute?> SetComposition = new(() =>
        NativeLibrary.TryGetExport(GetModuleHandle("user32.dll"), "SetWindowCompositionAttribute", out var entry)
            ? Marshal.GetDelegateForFunctionPointer<SetCompositionAttribute>(entry)
            : null);

    public static bool Apply(IntPtr window, bool transient = false, bool allowMaterial = true)
    {
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 17763)) return false;
        var dark = SystemInformation.HighContrast ? 0 : 1;
        Set(window, OperatingSystem.IsWindowsVersionAtLeast(10, 0, 18985) ? ImmersiveDarkMode : 19, dark);
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22621)) return false;
        var material = allowMaterial && AllowsTransparency() ? (transient ? TransientWindow : MainWindow) : NoBackdrop;
        Set(window, CornerPreference, 2);
        var accepted = Set(window, SystemBackdropType, material) == 0 && material != NoBackdrop;
        if (!transient) SetCaptionTint(window, accepted);
        return accepted;
    }

    internal static void SetCaptionTint(IntPtr window, bool hasBackdrop = false)
    {
        if (!OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22621)) return;
        var color = Theme.TitleSurface;
        Set(window, CaptionColor, hasBackdrop || Theme.HighContrast ? -1 : color.R | color.G << 8 | color.B << 16);
    }

    internal static void RefreshPopupTint(ToolStrip popup)
    {
        if (popup.Tag is MenuMaterial.TintedAcrylic && SetComposition.Value is { } composition)
            SetAcrylicAccent(popup.Handle, composition, AcrylicBlur);
    }

    public static void ApplyMainFrame(IntPtr window)
    {
        // O degradê Amber é pintado no cliente. Os flyouts pedem Acrylic de forma independente.
        Apply(window, transient: false, allowMaterial: false);
        var margins = new Margins();
        DwmExtendFrameIntoClientArea(window, ref margins);
    }

    internal static bool IsMenuTranslucent(ToolStrip popup) =>
        popup.Tag is MenuMaterial.TintedAcrylic or MenuMaterial.SystemAcrylic;

    public static MenuMaterial ExposeMenu(IntPtr window)
    {
        var enabled = Apply(window, transient: true);
        var material = enabled ? MenuMaterial.SystemAcrylic : MenuMaterial.Cocoa;
        if (enabled && SetComposition.Value is { } composition)
        {
            // The system backdrop does not expose a tint. Use the compositor's
            // acrylic accent when available and keep the documented DWM fallback.
            Set(window, SystemBackdropType, NoBackdrop);
            if (SetAcrylicAccent(window, composition, AcrylicBlur)) material = MenuMaterial.TintedAcrylic;
            else if (!Apply(window, transient: true)) material = MenuMaterial.Cocoa;
        }
        else if (SetComposition.IsValueCreated && SetComposition.Value is { } previous)
            SetAcrylicAccent(window, previous, 0);
        var margins = new Margins { Left = material == MenuMaterial.Cocoa ? 0 : -1 };
        if (DwmExtendFrameIntoClientArea(window, ref margins) == 0 || material == MenuMaterial.Cocoa) return material;
        if (SetComposition.Value is { } accent) SetAcrylicAccent(window, accent, 0);
        Apply(window, transient: true, allowMaterial: false);
        return MenuMaterial.Cocoa;
    }

    private static bool SetAcrylicAccent(IntPtr window, SetCompositionAttribute composition, int state)
    {
        var color = AmberTheme.Glass;
        var accent = new Accent { State = state, Flags = 2, Color = (uint)(color.R | color.G << 8 | color.B << 16) | (uint)color.A << 24 };
        var pointer = Marshal.AllocHGlobal(Marshal.SizeOf<Accent>());
        try
        {
            Marshal.StructureToPtr(accent, pointer, false);
            var payload = new CompositionData { Attribute = WindowAccentPolicy, Data = pointer, Size = (UIntPtr)Marshal.SizeOf<Accent>() };
            return composition(window, ref payload);
        }
        finally { Marshal.FreeHGlobal(pointer); }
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

    [StructLayout(LayoutKind.Sequential)]
    private struct Accent { public int State, Flags; public uint Color, Animation; }

    [StructLayout(LayoutKind.Sequential)]
    private struct CompositionData { public int Attribute; public IntPtr Data; public UIntPtr Size; }

    [UnmanagedFunctionPointer(CallingConvention.Winapi)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private delegate bool SetCompositionAttribute(IntPtr window, ref CompositionData attribute);

    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string name);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SystemParametersInfo(uint action, uint parameter, out int value, uint flags);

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
