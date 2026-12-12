using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;

internal static class SetWindowsProductName
{
    private static readonly IntPtr Version = new IntPtr(16);
    private static readonly IntPtr Id = new IntPtr(1);
    private delegate bool LanguageCallback(IntPtr module, IntPtr type, IntPtr name, ushort language, IntPtr data);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr LoadLibraryEx(string name, IntPtr file, uint flags);
    [DllImport("kernel32.dll")]
    private static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr FindResource(IntPtr module, IntPtr name, IntPtr type);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr LoadResource(IntPtr module, IntPtr resource);
    [DllImport("kernel32.dll")]
    private static extern IntPtr LockResource(IntPtr resource);
    [DllImport("kernel32.dll")]
    private static extern int SizeofResource(IntPtr module, IntPtr resource);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool EnumResourceLanguages(IntPtr module, IntPtr type, IntPtr name, LanguageCallback callback, IntPtr data);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr BeginUpdateResource(string file, bool deleteExisting);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool UpdateResource(IntPtr update, IntPtr type, IntPtr name, ushort language, byte[] data, int length);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool EndUpdateResource(IntPtr update, bool discard);

    private static void Main(string[] args)
    {
        IntPtr donor = OpenResources(args[0]);
        byte[] data;
        try
        {
            IntPtr resource = FindResource(donor, Id, Version);
            if (resource == IntPtr.Zero) throw new Win32Exception();
            IntPtr content = LockResource(LoadResource(donor, resource));
            if (content == IntPtr.Zero) throw new Win32Exception();
            data = new byte[SizeofResource(donor, resource)];
            Marshal.Copy(content, data, 0, data.Length);
        }
        finally { FreeLibrary(donor); }

        var languages = new List<ushort>();
        IntPtr target = OpenResources(args[1]);
        try
        {
            if (!EnumResourceLanguages(target, Version, Id, (file, type, name, language, state) =>
            {
                languages.Add(language);
                return true;
            }, IntPtr.Zero)) throw new Win32Exception();
        }
        finally { FreeLibrary(target); }

        IntPtr update = BeginUpdateResource(args[1], false);
        if (update == IntPtr.Zero) throw new Win32Exception();
        bool updated = false;
        try
        {
            foreach (ushort language in languages)
                if (!UpdateResource(update, Version, Id, language, data, data.Length)) throw new Win32Exception();
            updated = true;
        }
        finally
        {
            if (!EndUpdateResource(update, !updated) && updated) throw new Win32Exception();
        }
    }

    private static IntPtr OpenResources(string file)
    {
        IntPtr handle = LoadLibraryEx(file, IntPtr.Zero, 0x22);
        if (handle == IntPtr.Zero) throw new Win32Exception();
        return handle;
    }
}
