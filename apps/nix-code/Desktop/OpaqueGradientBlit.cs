using System.Runtime.InteropServices;

namespace NixCode;

internal sealed class OpaqueGradientBlit : IDisposable
{
    private IntPtr canvas;
    private readonly IntPtr bitmap;
    private readonly IntPtr previous;

    private OpaqueGradientBlit(IntPtr canvas, IntPtr bitmap, IntPtr previous)
    {
        this.canvas = canvas;
        this.bitmap = bitmap;
        this.previous = previous;
    }

    public static OpaqueGradientBlit? Create(Bitmap pixels)
    {
        var canvas = CreateCompatibleDC(IntPtr.Zero);
        if (canvas == IntPtr.Zero) return null;

        var bitmap = IntPtr.Zero;
        var transferred = false;
        try
        {
            bitmap = pixels.GetHbitmap();
            var previous = SelectObject(canvas, bitmap);
            if (previous == IntPtr.Zero || previous == new IntPtr(-1)) return null;
            var copy = new OpaqueGradientBlit(canvas, bitmap, previous);
            transferred = true;
            return copy;
        }
        catch (ExternalException)
        {
            return null;
        }
        finally
        {
            if (!transferred)
            {
                DeleteDC(canvas);
                if (bitmap != IntPtr.Zero) DeleteObject(bitmap);
            }
        }
    }

    public bool Draw(Graphics graphics, Rectangle destination, Point source, byte alpha = 255)
    {
        if (canvas == IntPtr.Zero || graphics.PageScale != 1 ||
            graphics.PageUnit is not (GraphicsUnit.Display or GraphicsUnit.Pixel))
            return false;
        using var transform = graphics.Transform;
        if (!transform.IsIdentity) return false;
        using var clip = graphics.Clip;
        if (!clip.IsInfinite(graphics))
        {
            var rectangles = clip.GetRegionScans(transform);
            if (rectangles.Length != 1 || !rectangles[0].Contains(destination)) return false;
        }

        var handle = graphics.GetHdc();
        try
        {
            if (alpha != byte.MaxValue)
                return AlphaBlend(handle, destination.X, destination.Y, destination.Width, destination.Height,
                    canvas, source.X, source.Y, destination.Width, destination.Height, (uint)alpha << 16);

            const uint sourceCopy = 0x00CC0020; // SRCCOPY
            return BitBlt(handle, destination.X, destination.Y, destination.Width, destination.Height,
                canvas, source.X, source.Y, sourceCopy);
        }
        finally { graphics.ReleaseHdc(handle); }
    }

    public void Dispose()
    {
        if (canvas == IntPtr.Zero) return;
        SelectObject(canvas, previous);
        DeleteObject(bitmap);
        DeleteDC(canvas);
        canvas = IntPtr.Zero;
    }

    [DllImport("msimg32")] private static extern bool AlphaBlend(IntPtr destination, int x, int y, int width, int height,
        IntPtr source, int sourceX, int sourceY, int sourceWidth, int sourceHeight, uint blend);
    [DllImport("gdi32")] private static extern IntPtr CreateCompatibleDC(IntPtr canvas);
    [DllImport("gdi32")] private static extern IntPtr SelectObject(IntPtr canvas, IntPtr bitmap);
    [DllImport("gdi32")] private static extern bool DeleteObject(IntPtr bitmap);
    [DllImport("gdi32")] private static extern bool DeleteDC(IntPtr canvas);
    [DllImport("gdi32")] private static extern bool BitBlt(IntPtr destination, int x, int y, int width, int height,
        IntPtr source, int sourceX, int sourceY, uint raster);
}
