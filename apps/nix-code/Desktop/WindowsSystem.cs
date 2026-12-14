using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;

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
        Settings settings;
        try
        {
            if (File.Exists(PathToSettings))
            {
                var result = JsonSerializer.Deserialize<Settings>(File.ReadAllText(PathToSettings));
                if (result is not null && result.Models is { Length: 3 } && result.OnlineModels is { Length: 3 } &&
                    result.Profile is >= 0 and <= 2)
                {
                    settings = result;
                    ApplyBundledRuntimeIfNeeded(settings);
                    return settings;
                }
            }
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException) { }
        settings = new Settings();
        ApplyBundledRuntimeIfNeeded(settings);
        return settings;
    }

    private static void ApplyBundledRuntimeIfNeeded(Settings settings)
    {
        var store = StoreRuntime.Detect("NIX Code", StatePath);
        if ((string.IsNullOrWhiteSpace(settings.Runtime) || !File.Exists(settings.Runtime)) &&
            store.PreferredBundledRuntime(settings.Vulkan) is { } bundled)
        {
            settings.Runtime = bundled;
        }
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
        var report = HardwareAdvisor.Analyze(Settings.StatePath);
        var hw = report.Hardware;
        var gpuLines = hw.Gpus.Length > 0
            ? string.Join("\n", hw.Gpus.Select(g =>
                g.VramBytes > 0
                    ? $"{g.Name} · {g.VramBytes / Gib:0.0} GiB VRAM ({(g.Dedicated ? (en ? "dedicated" : "dedicada") : (en ? "integrated" : "integrada"))})"
                    : g.Name))
            : (en ? "No GPU detected" : "Nenhuma GPU detectada");
        var rec = report.Models.First(m => m.Recommended);
        var modelLines = string.Join("\n", report.Models.Select(m =>
        {
            var tag = m.Recommended ? (en ? "[RECOMMENDED]" : "[RECOMENDADO]")
                : m.Tier == "fast" ? (en ? "[FAST]" : "[RÁPIDO]")
                : m.Tier == "max" ? (en ? "[MAX]" : "[MÁXIMA]")
                : m.Fit is "too_heavy" or "no_disk" ? (en ? "[HEAVY]" : "[PESADO]") : "";
            return $"  • {m.Label} ({m.SizeBytes / 1e9:0.00} GB) {tag} — {m.Reason}";
        }));
        var store = StoreRuntime.Detect("NIX Code", Settings.StatePath);
        var edition = store.IsPackagedMsix ? "Microsoft Store Edition (MSIX)" : "Standalone Edition";
        return $"NIX Amber 1.0.0 · {edition} · {RuntimeInformation.OSDescription} · {RuntimeInformation.OSArchitecture}\n{hw.CpuName} ({hw.LogicalCores} threads)\n" +
            $"RAM {(hw.TotalRamBytes > 0 ? $"{hw.TotalRamBytes / Gib:0.0} GiB · {hw.AvailableRamBytes / Gib:0.0} GiB {(en ? "free" : "livres")}" : "?")}\n" +
            $"{gpuLines}\n{hw.StorageDrive} {hw.FreeDiskBytes / Gib:0.0} GiB {(en ? "free" : "livres")}\n" +
            $"Vulkan / CUDA DLL: {hw.HasVulkanDll} / {hw.HasCudaDll}\n" +
            (en ? $"Distribution channel: {store.Channel} ({store.UpdateChannelLabel})\n"
                : $"Canal de distribuição: {store.Channel} ({store.UpdateChannelLabel})\n") +
            (en ? $"Recommended GGUF: {rec.Label} ({(rec.UseVulkan ? $"Vulkan · {rec.SuggestedGpuLayers} GPU layers" : "CPU")})\n"
                : $"GGUF recomendado: {rec.Label} ({(rec.UseVulkan ? $"Vulkan · {rec.SuggestedGpuLayers} camadas GPU" : "CPU")})\n") +
            modelLines +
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
}
