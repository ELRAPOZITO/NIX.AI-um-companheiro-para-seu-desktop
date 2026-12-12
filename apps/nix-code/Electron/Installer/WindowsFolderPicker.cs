using System;
using System.Runtime.InteropServices;

internal static class WindowsFolderPicker
{
    private const uint PickFolders = 0x20;
    private const uint ForceFileSystem = 0x40;
    private const uint DontAddToRecent = 0x02000000;
    private const uint FileSystemPath = 0x80058000;
    private const int Canceled = unchecked((int)0x800704C7);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int SHCreateItemFromParsingName(
        string path, IntPtr binding, ref Guid itemInterface, out ShellItem item);

    internal static string Show(IntPtr owner, string initialFolder)
    {
        var openDialogClass = new Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7");
        var dialog = (FileDialog)Activator.CreateInstance(Type.GetTypeFromCLSID(openDialogClass));
        ShellItem initial = null;
        ShellItem selected = null;
        try
        {
            uint options;
            dialog.GetOptions(out options);
            dialog.SetOptions(options | PickFolders | ForceFileSystem | DontAddToRecent);
            dialog.SetTitle("Pasta de instalação do NIX Amber");
            dialog.SetOkButtonLabel("Selecionar pasta");
            var itemInterface = typeof(ShellItem).GUID;
            if (SHCreateItemFromParsingName(initialFolder, IntPtr.Zero, ref itemInterface, out initial) >= 0)
                dialog.SetFolder(initial);
            int result = dialog.Show(owner);
            if (result == Canceled) return null;
            Marshal.ThrowExceptionForHR(result);
            dialog.GetResult(out selected);
            string path;
            selected.GetDisplayName(FileSystemPath, out path);
            return path;
        }
        finally
        {
            if (selected != null) Marshal.ReleaseComObject(selected);
            if (initial != null) Marshal.ReleaseComObject(initial);
            Marshal.ReleaseComObject(dialog);
        }
    }

    [ComImport, Guid("42F85136-DB7E-439C-85F1-E4075D135FC8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface FileDialog
    {
        [PreserveSig] int Show(IntPtr owner);
        void SetFileTypes(uint count, IntPtr spec);
        void SetFileTypeIndex(uint index);
        void GetFileTypeIndex(out uint index);
        void Advise(IntPtr handlers, out uint cookie);
        void Unadvise(uint cookie);
        void SetOptions(uint options);
        void GetOptions(out uint options);
        void SetDefaultFolder(ShellItem item);
        void SetFolder(ShellItem item);
        void GetFolder(out ShellItem item);
        void GetCurrentSelection(out ShellItem item);
        void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string name);
        void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string name);
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
        void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string text);
        void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string label);
        void GetResult(out ShellItem item);
    }

    [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface ShellItem
    {
        void BindToHandler(IntPtr binding, ref Guid handler, ref Guid iid, out IntPtr result);
        void GetParent(out ShellItem parent);
        void GetDisplayName(uint type, [MarshalAs(UnmanagedType.LPWStr)] out string name);
    }
}
