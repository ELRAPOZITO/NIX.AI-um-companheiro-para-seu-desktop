using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Win32;

namespace NixCode;

internal sealed class Settings
{
    public string Backend { get; set; } = "GGUF";
    public string Runtime { get; set; } = "";
    public string[] Models { get; set; } = ["", "", ""];
    public string[] OnlineModels { get; set; } = ["", "", ""];
    public string Endpoint { get; set; } = "http://127.0.0.1:11434/v1/";
    public int Profile { get; set; } = 1;
    public bool Vulkan { get; set; } = true;
    public string Git { get; set; } = "";
    public string? Wsl { get; set; }
    public bool ReducedMotion { get; set; }
    public int Glow { get; set; } = 70;
    public FacePreferences Appearance { get; set; } = new();
    public bool ShowTools { get; set; }
    public bool ShowSidebar { get; set; } = true;
    public int SidebarWidth { get; set; } = AmberTheme.SidebarWidth;
    public string Alias { get; set; } = "";
    public ChatEntry? LastChat { get; set; }
    public string Language { get; set; } = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
    public string? LastWorkspace { get; set; }
    public int MaxCalls { get; set; } = 18;
    public static string StatePath { get; } = Environment.GetEnvironmentVariable("NIX_CODE_DATA_HOME") is { } path &&
        Path.IsPathFullyQualified(path) ? Path.GetFullPath(path) : Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NIX Code");
    public static string OfficialRepo { get; } = "https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop";
    private static string PathToSettings => Path.Combine(StatePath, "settings.json");

    public static Settings Load()
    {
        try
        {
            if (File.Exists(PathToSettings))
            {
                var result = JsonSerializer.Deserialize<Settings>(File.ReadAllText(PathToSettings));
                if (result is not null && result.Models is { Length: 3 } && result.OnlineModels is { Length: 3 } &&
                    result.Profile is >= 0 and <= 2)
                    return result;
            }
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException) { }
        return new Settings();
    }

    public void Save()
    {
        Directory.CreateDirectory(StatePath);
        var temp = Path.Combine(StatePath, Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            File.WriteAllText(temp, JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true }));
            File.Move(temp, PathToSettings, true);
        }
        finally
        {
            if (File.Exists(temp)) File.Delete(temp);
        }
    }

    public string? DetectGit()
    {
        if (File.Exists(Git) && Path.IsPathFullyQualified(Git)) return Git;
        var path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Git", "cmd", "git.exe");
        return File.Exists(path) ? path : null;
    }
}

internal static class WindowsCredentials
{
    private static string Target(Uri endpoint) => "NIX Code/" + endpoint.AbsoluteUri;
    public static string? Read(Uri endpoint)
    {
        if (!CredRead(Target(endpoint), 1, 0, out var native)) return null;
        try
        {
            var value = Marshal.PtrToStructure<Credential>(native);
            return Marshal.PtrToStringUni(value.Blob, checked((int)(value.BlobSize / 2)));
        }
        finally { CredFree(native); }
    }

    public static void Write(Uri endpoint, string key)
    {
        if (key.Length > 1200 || key.Any(char.IsControl))
            throw new ArgumentException("Chave inválida.");
        var blob = Marshal.StringToCoTaskMemUni(key);
        try
        {
            var credential = new Credential
            {
                Type = 1, Name = Target(endpoint), Blob = blob, BlobSize = (uint)(key.Length * 2),
                Persist = 2, User = "NIX Code"
            };
            if (!CredWrite(ref credential, 0))
                throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        }
        finally { Marshal.ZeroFreeCoTaskMemUnicode(blob); }
    }

    public static void Delete(Uri endpoint)
    {
        if (!CredDelete(Target(endpoint), 1, 0) && Marshal.GetLastWin32Error() != 1168)
            throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Credential
    {
        public uint Flags, Type;
        public string Name, Comment;
        public long LastWritten;
        public uint BlobSize;
        public IntPtr Blob;
        public uint Persist, AttributeCount;
        public IntPtr Attributes;
        public string Alias, User;
    }

    [DllImport("advapi32", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredRead(string name, uint type, uint flags, out IntPtr credential);
    [DllImport("advapi32", EntryPoint = "CredWriteW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredWrite(ref Credential credential, uint flags);
    [DllImport("advapi32", EntryPoint = "CredDeleteW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredDelete(string name, uint type, uint flags);
    [DllImport("advapi32")]
    private static extern void CredFree(IntPtr credential);
}

internal static class Diagnostics
{
    private const double Gib = 1024 * 1024 * 1024d;
    public static string Hardware(Settings options, bool en)
    {
        var cpu = Registry.GetValue(@"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString", null)
            as string ?? "CPU";
        var gpu = new List<string>();
        using var adapters = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}");
        foreach (var name in adapters?.GetSubKeyNames() ?? [])
        {
            using var adapter = adapters?.OpenSubKey(name);
            if (adapter?.GetValue("DriverDesc") is not string description) continue;
            var value = adapter.GetValue("HardwareInformation.qwMemorySize");
            gpu.Add(value is long bytes && bytes > 0 ? $"{description} · {bytes / Gib:0.0} GiB VRAM" : description);
        }
        var ram = new MemoryStatus { Length = (uint)Marshal.SizeOf<MemoryStatus>() };
        var available = GlobalMemoryStatusEx(ref ram);
        var disk = new DriveInfo(Path.GetPathRoot(Settings.StatePath)!);
        var suggested = !available ? "1–4B Q4" : ram.TotalPhysical / Gib >= 24 ? "7–14B Q4" :
            ram.TotalPhysical / Gib >= 14 ? "4–7B Q4" : "1–4B Q4";
        var system = Environment.GetFolderPath(Environment.SpecialFolder.System);
        return $"NIX Amber 1.0.0 · {RuntimeInformation.OSDescription} · {RuntimeInformation.OSArchitecture}\n{cpu.Trim()}\n" +
            $"RAM {(available ? $"{ram.TotalPhysical / Gib:0.0} GiB · {ram.AvailablePhysical / Gib:0.0} GiB {(en ? "free" : "livres")}" : "?")}\n" +
            $"{string.Join("\n", gpu)}\n{disk.Name} {disk.AvailableFreeSpace / Gib:0.0} GiB {(en ? "free" : "livres")}\n" +
            $"Vulkan / CUDA DLL: {File.Exists(Path.Combine(system, "vulkan-1.dll"))} / {File.Exists(Path.Combine(system, "nvcuda.dll"))}\n" +
            (en ? "DLL detection does not validate acceleration. Suggested model size: " :
                "A presença da DLL não valida a aceleração. Faixa de modelo sugerida: ") + suggested +
            $"\n{(en ? "Backend" : "Motor")}: {options.Backend}\nWSL: {options.Wsl ?? "—"}";
    }

    public static async Task<(string Label, string[] Names)> WslAsync(CancellationToken ct)
    {
        var wsl = ProcessRunner.SystemExecutable("wsl.exe");
        if (!File.Exists(wsl)) return ("WSL indisponível.", []);
        var root = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        var report = await ProcessRunner.RunAsync(new(wsl, ["--list", "--verbose"], root, Encoding.Unicode),
            null, TimeSpan.FromSeconds(15), ct);
        if (report.ExitCode != 0)
            return ((report.Stdout + report.Stderr).Contains("E_ACCESSDENIED", StringComparison.Ordinal)
                ? "Wsl/E_ACCESSDENIED. Confira a conta do Windows e as permissões desta sessão."
                : $"WSL terminou com código {report.ExitCode}. Confira a instalação e as distribuições.", []);
        var lines = report.Stdout.Trim('\uFEFF').Split('\n', StringSplitOptions.RemoveEmptyEntries);
        var names = lines.Skip(1).Select(line => line.Trim().TrimStart('*').Trim()
            .Split("  ", StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault())
            .Where(name => !string.IsNullOrWhiteSpace(name)).Select(name => name!).ToArray();
        return (report.Stdout.Trim(), names);
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MemoryStatus
    {
        public uint Length, Load;
        public ulong TotalPhysical, AvailablePhysical, TotalPageFile, AvailablePageFile,
            TotalVirtual, AvailableVirtual, AvailableExtendedVirtual;
    }

    [DllImport("kernel32", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GlobalMemoryStatusEx(ref MemoryStatus information);
}
