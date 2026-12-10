using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace NixCode;

internal sealed class DirectoryGuard : IDisposable
{
    private readonly List<SafeFileHandle> handles = [];

    public DirectoryGuard(string directory)
    {
        if (!OperatingSystem.IsWindows()) return;
        var parents = new Stack<DirectoryInfo>();
        for (var item = new DirectoryInfo(directory); item.Parent is not null; item = item.Parent)
            parents.Push(item);
        try
        {
            foreach (var item in parents)
            {
                // FILE_SHARE_DELETE is deliberately absent. Hold the directory while resolving and modifying files.
                var handle = Open(item.FullName, 0x80, 3, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero);
                if (handle.IsInvalid)
                {
                    handle.Dispose();
                    throw new IOException("Não foi possível fixar o diretório de trabalho.");
                }
                handles.Add(handle);
                if (!AttributeTag(handle, 9, out var info, 8) ||
                    (info.Attributes & (uint)FileAttributes.ReparsePoint) != 0)
                    throw new IOException("O caminho do projeto mudou ou aponta para um link.");
            }
        }
        catch
        {
            Dispose();
            throw;
        }
    }

    public void Dispose()
    {
        foreach (var handle in handles) handle.Dispose();
        handles.Clear();
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct AttributeTagInfo { public uint Attributes, Tag; }

    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true, EntryPoint = "CreateFileW")]
    private static extern SafeFileHandle Open(string path, uint access, uint share, IntPtr security, uint disposition,
        uint flags, IntPtr template);

    [DllImport("kernel32", SetLastError = true, EntryPoint = "GetFileInformationByHandleEx")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool AttributeTag(SafeFileHandle file, int informationClass, out AttributeTagInfo info, uint size);
}
