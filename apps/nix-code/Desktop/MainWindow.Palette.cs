namespace NixCode;

internal sealed partial class MainWindow
{
    private const int PaletteMilliseconds = 360;
    private readonly System.Windows.Forms.Timer paletteTimer = new() { Interval = 16 };
    private long paletteStarted;
    private float paletteFrom;
    private float paletteTarget;

    private void ChangeModePalette(bool ai, bool animate)
    {
        paletteTimer.Stop();
        paletteFrom = AmberTheme.AiAmount;
        paletteTarget = ai ? 1 : 0;
        if (!animate || !Theme.AnimateMenus || paletteFrom == paletteTarget)
        {
            ApplyModePaletteFrame(paletteTarget);
            return;
        }
        paletteStarted = Environment.TickCount64;
        paletteTimer.Start();
    }

    private void AnimateModePalette()
    {
        var time = Theme.AnimateMenus
            ? Math.Clamp((Environment.TickCount64 - paletteStarted) / (float)PaletteMilliseconds, 0, 1)
            : 1;
        if (time == 1)
        {
            paletteTimer.Stop();
            ApplyModePaletteFrame(paletteTarget);
            return;
        }

        var easing = time * time * (3 - 2 * time);
        ApplyModePaletteFrame(paletteFrom + (paletteTarget - paletteFrom) * easing);
    }

    private void ApplyModePaletteFrame(float amount)
    {
        AmberTheme.SetModePalette(amount);
        face.SetModePalette(Theme.HighContrast ? 0 : amount);
        if (Theme.HighContrast) return;

        Theme.RefreshColors(this);
        foreach (var control in Descendants(this))
            Theme.RefreshColors(control);
        Theme.RefreshOpenPopups();
        if (IsHandleCreated && !fullScreen && WindowState != FormWindowState.Minimized)
            DarkTitleBar.SetCaptionTint(Handle);
        const uint frame = 0x0181; // RDW_INVALIDATE | RDW_ALLCHILDREN | RDW_UPDATENOW
        if (!Visible || applyingNativeWindowState || composingMaximize || InLiveResize ||
            WindowState == FormWindowState.Minimized || !RedrawWindow(Handle, IntPtr.Zero, IntPtr.Zero, frame))
            Invalidate(true);
    }
}
