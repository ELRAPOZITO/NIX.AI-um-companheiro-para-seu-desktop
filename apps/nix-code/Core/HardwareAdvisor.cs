using System.Runtime.InteropServices;
using System.Text;

namespace NixCode;

public sealed record GpuInfo(string Name, long VramBytes, bool Dedicated);

public sealed record HardwareProfile(
    string CpuName,
    int LogicalCores,
    long TotalRamBytes,
    long AvailableRamBytes,
    long FreeDiskBytes,
    string StorageDrive,
    GpuInfo[] Gpus,
    GpuInfo? PrimaryGpu,
    bool HasVulkanDll,
    bool HasCudaDll,
    string RecommendedBackend,
    int RecommendedGpuLayers);

public sealed record ModelCatalogEntry(
    string Name,
    string Label,
    long SizeBytes,
    double EstimatedMemoryGb,
    string Summary);

public sealed record ModelRecommendation(
    string Name,
    string Label,
    long SizeBytes,
    double EstimatedMemoryGb,
    string Tier,
    string Fit,
    bool Recommended,
    bool UseVulkan,
    int SuggestedGpuLayers,
    bool EnoughDisk,
    string Reason);

public sealed record HardwareReport(
    HardwareProfile Hardware,
    ModelRecommendation[] Models,
    string RecommendedModelName,
    string FastModelName,
    string? MaxModelName,
    string Summary);

public static class HardwareAdvisor
{
    private const double Gib = 1024d * 1024d * 1024d;

    public static readonly ModelCatalogEntry[] Catalog =
    [
        new("Qwen3-0.6B-Q8_0.gguf", "Qwen3 0.6B (Q8_0)", 639_446_688L, 1.3,
            "Ultraleve e instantâneo, ideal para PCs com pouca RAM."),
        new("Qwen3-1.7B-Q8_0.gguf", "Qwen3 1.7B (Q8_0)", 1_834_426_016L, 2.7,
            "Leve e ágil para conversas cotidianas em notebooks e 8–12 GB de RAM."),
        new("Qwen3-4B-Instruct-2507-Q4_K_M.gguf", "Qwen3 4B Instruct (Q4_K_M)", 2_497_281_120L, 3.8,
            "Ótimo equilíbrio de raciocínio e velocidade em 12–16 GB RAM ou GPU 6+ GB."),
        new("Qwen3-8B-Q4_K_M.gguf", "Qwen3 8B (Q4_K_M)", 5_027_783_488L, 6.4,
            "Alta inteligência para conversa e código; brilha em GPUs de 8+ GB VRAM."),
        new("Qwen3-14B-Q4_K_M.gguf", "Qwen3 14B (Q4_K_M)", 9_001_752_960L, 10.8,
            "Máxima qualidade local para GPUs de 12+ GB VRAM ou híbrido com 24+ GB RAM.")
    ];

    public static HardwareProfile Detect(string? storagePath = null)
    {
        var path = string.IsNullOrWhiteSpace(storagePath)
            ? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
            : storagePath;
        var driveName = Path.GetPathRoot(Path.GetFullPath(path)) ?? "C:\\";
        long freeDisk = 0;
        try { freeDisk = new DriveInfo(driveName).AvailableFreeSpace; }
        catch (IOException) { }
        catch (ArgumentException) { }

        if (!OperatingSystem.IsWindows())
        {
            var gcMem = GC.GetGCMemoryInfo().TotalAvailableMemoryBytes;
            return new("CPU", Environment.ProcessorCount, gcMem, gcMem / 2, freeDisk, driveName,
                [], null, false, false, "cpu", 0);
        }

        var cpu = ReadRegistryString(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString")?.Trim();
        if (string.IsNullOrWhiteSpace(cpu)) cpu = "Processador x64";

        var gpus = DetectWindowsGpus();
        var primary = gpus
            .OrderByDescending(g => g.Dedicated)
            .ThenByDescending(g => g.VramBytes)
            .FirstOrDefault();

        var mem = new MemoryStatusEx { Length = (uint)Marshal.SizeOf<MemoryStatusEx>() };
        long totalRam = 0, availRam = 0;
        if (GlobalMemoryStatusEx(ref mem))
        {
            totalRam = (long)mem.TotalPhysical;
            availRam = (long)mem.AvailablePhysical;
        }

        var sys = Environment.GetFolderPath(Environment.SpecialFolder.System);
        var hasVulkan = File.Exists(Path.Combine(sys, "vulkan-1.dll"));
        var hasCuda = File.Exists(Path.Combine(sys, "nvcuda.dll"));
        var useVulkan = hasVulkan && primary is { Dedicated: true } && primary.VramBytes >= (long)(3.5 * Gib);
        var gpuLayers = useVulkan ? 99 : 0;

        return new(cpu, Environment.ProcessorCount, totalRam, availRam, freeDisk, driveName,
            gpus, primary, hasVulkan, hasCuda, useVulkan ? "vulkan" : "cpu", gpuLayers);
    }

    public static HardwareReport Analyze(string? storagePath = null) => Recommend(Detect(storagePath));

    public static HardwareReport Recommend(HardwareProfile hardware)
    {
        var ramGb = hardware.TotalRamBytes / Gib;
        var vramGb = hardware.PrimaryGpu is { Dedicated: true } d ? d.VramBytes / Gib : 0d;
        var canVulkan = hardware.HasVulkanDll && vramGb >= 3.5;
        // Margem segura de memória: 84% da VRAM dedicada para offloading total, 72% da RAM para CPU/híbrido.
        var usableVramGb = canVulkan ? vramGb * 0.84 : 0d;
        var usableRamGb = Math.Max(1.0, ramGb * 0.72);
        var freeDiskGb = hardware.FreeDiskBytes / Gib;

        // Avalia cada modelo do catálogo contra VRAM, RAM e disco do computador.
        var evaluated = new List<(ModelCatalogEntry Entry, string Fit, bool Vulkan, int Layers, bool DiskOk, string Reason)>();
        foreach (var entry in Catalog)
        {
            var neededDiskGb = (entry.SizeBytes / Gib) + 1.0;
            var diskOk = freeDiskGb <= 0 || freeDiskGb >= neededDiskGb;

            string fit;
            bool vulkan = false;
            int layers = 0;
            string reason;

            if (!diskOk)
            {
                fit = "no_disk";
                reason = $"Espaço insuficiente em {hardware.StorageDrive} ({freeDiskGb:0.0} GB livres; precisa de ~{neededDiskGb:0.0} GB).";
            }
            else if (canVulkan && entry.EstimatedMemoryGb <= usableVramGb)
            {
                fit = "ideal";
                vulkan = true;
                layers = 99;
                reason = $"Cabe inteiro na VRAM da {hardware.PrimaryGpu!.Name} ({vramGb:0.0} GB) via Vulkan — velocidade máxima.";
            }
            else if (canVulkan && entry.EstimatedMemoryGb <= usableVramGb + usableRamGb * 0.65 && ramGb >= 16)
            {
                fit = "hybrid";
                vulkan = true;
                layers = Math.Clamp((int)Math.Round(32 * (usableVramGb / entry.EstimatedMemoryGb)), 8, 40);
                reason = $"Modo híbrido GPU+RAM (~{layers} camadas na VRAM + resto nos {ramGb:0.0} GB de RAM).";
            }
            else if (entry.EstimatedMemoryGb <= usableRamGb)
            {
                fit = ramGb >= entry.EstimatedMemoryGb * 2.3 ? "ideal" : "cpu_ok";
                vulkan = false;
                layers = 0;
                reason = $"Roda em CPU usando ~{entry.EstimatedMemoryGb:0.0} GB dos {ramGb:0.0} GB de RAM disponíveis.";
            }
            else
            {
                fit = "too_heavy";
                vulkan = false;
                layers = 0;
                reason = $"Pesado demais para este PC (~{entry.EstimatedMemoryGb:0.0} GB exigidos; RAM {ramGb:0.0} GB" +
                    (vramGb > 0 ? $", VRAM {vramGb:0.0} GB" : "") + ").";
            }

            evaluated.Add((entry, fit, vulkan, layers, diskOk, reason));
        }

        // Seleciona o modelo principal recomendado: maior modelo que roda "ideal" (GPU completa ou folga em RAM),
        // caindo para o maior "cpu_ok" ou o 0.6B ultraleve se o PC for bem restrito.
        var recommendedItem = evaluated
            .Where(x => x.DiskOk && x.Fit == "ideal")
            .OrderByDescending(x => x.Entry.SizeBytes)
            .FirstOrDefault();
        if (recommendedItem.Entry is null)
        {
            recommendedItem = evaluated
                .Where(x => x.DiskOk && x.Fit is "cpu_ok" or "hybrid")
                .OrderByDescending(x => x.Entry.SizeBytes)
                .FirstOrDefault();
        }
        if (recommendedItem.Entry is null) recommendedItem = evaluated[0];

        // Seleciona o modelo rápido (menor que o recomendado e ideal, ou 0.6B).
        var fastItem = evaluated
            .Where(x => x.DiskOk && x.Fit is "ideal" or "cpu_ok" && x.Entry.SizeBytes < recommendedItem.Entry.SizeBytes)
            .OrderByDescending(x => x.Entry.SizeBytes <= 2_600_000_000L ? x.Entry.SizeBytes : 0)
            .FirstOrDefault();
        if (fastItem.Entry is null) fastItem = evaluated[0];

        // Seleciona máxima qualidade possível (se houver um modelo maior viável em modo híbrido ou ideal).
        var maxItem = evaluated
            .Where(x => x.DiskOk && x.Fit is "ideal" or "hybrid" or "cpu_ok" && x.Entry.SizeBytes > recommendedItem.Entry.SizeBytes)
            .OrderByDescending(x => x.Entry.SizeBytes)
            .FirstOrDefault();

        var recommendations = evaluated.Select(item =>
        {
            var isRec = item.Entry.Name == recommendedItem.Entry.Name;
            var isFast = !isRec && item.Entry.Name == fastItem.Entry.Name;
            var isMax = !isRec && maxItem.Entry is not null && item.Entry.Name == maxItem.Entry.Name;
            var tier = isRec ? "recommended" : isFast ? "fast" : isMax ? "max" : "available";
            return new ModelRecommendation(
                item.Entry.Name, item.Entry.Label, item.Entry.SizeBytes, item.Entry.EstimatedMemoryGb,
                tier, item.Fit, isRec, item.Vulkan, item.Layers, item.DiskOk, item.Reason);
        }).ToArray();

        var gpuText = hardware.PrimaryGpu is { } g
            ? $"{g.Name} ({(g.VramBytes > 0 ? $"{g.VramBytes / Gib:0.0} GB VRAM" : "GPU integrada")})"
            : "Sem GPU dedicada detectada";
        var summary = $"{hardware.CpuName} · {ramGb:0.0} GB RAM · {gpuText} · Motor sugerido: " +
            (canVulkan ? "Vulkan (GPU)" : "CPU") + $" · Recomendado: {recommendedItem.Entry.Label}";

        return new(hardware, recommendations, recommendedItem.Entry.Name, fastItem.Entry.Name,
            maxItem.Entry?.Name, summary);
    }

    public static bool IsDedicatedGpu(string name, long vramBytes)
    {
        if (string.IsNullOrWhiteSpace(name)) return false;
        var upper = name.ToUpperInvariant();
        if (upper.Contains("MICROSOFT BASIC") || upper.Contains("PARSEC") || upper.Contains("VIRTUAL") ||
            upper.Contains("REMOTE") || upper.Contains("MIRAGE"))
            return false;
        if (upper.Contains("INTEL") && (upper.Contains("UHD") || upper.Contains("IRIS") || upper.Contains("HD GRAPHICS")))
            return false;
        if (upper.Contains("NVIDIA") || upper.Contains("GEFORCE") || upper.Contains("RTX") || upper.Contains("GTX") ||
            upper.Contains("QUADRO") || upper.Contains("RADEON RX") || upper.Contains("RADEON PRO") ||
            upper.Contains("RADEON VII") || upper.Contains("INTEL(R) ARC") || upper.Contains("ARC(TM)"))
            return vramBytes >= (long)(2.0 * Gib);
        return vramBytes >= (long)(3.5 * Gib);
    }

    private static GpuInfo[] DetectWindowsGpus()
    {
        const string displayClass = @"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";
        var list = new List<GpuInfo>();
        if (RegOpenKeyEx(HkeyLocalMachine, displayClass, 0, KeyRead, out var root) != 0)
            return [];
        try
        {
            var nameBuffer = new char[128];
            for (uint index = 0; ; index++)
            {
                var len = (uint)nameBuffer.Length;
                var status = RegEnumKeyEx(root, index, nameBuffer, ref len, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
                if (status != 0) break;
                var subName = new string(nameBuffer, 0, (int)len);
                if (subName.Length != 4 || !subName.All(char.IsDigit)) continue;
                var subPath = displayClass + "\\" + subName;
                var desc = ReadRegistryString(subPath, "DriverDesc")?.Trim();
                if (string.IsNullOrWhiteSpace(desc)) continue;
                var vram = ReadRegistryQwordOrDword(subPath, "HardwareInformation.qwMemorySize")
                    ?? ReadRegistryQwordOrDword(subPath, "HardwareInformation.MemorySize")
                    ?? 0L;
                list.Add(new(desc, Math.Max(0L, vram), IsDedicatedGpu(desc, vram)));
            }
        }
        finally { RegCloseKey(root); }
        return list.ToArray();
    }

    private static string? ReadRegistryString(string subKey, string valueName)
    {
        if (RegOpenKeyEx(HkeyLocalMachine, subKey, 0, KeyRead, out var key) != 0) return null;
        try
        {
            uint size = 0;
            if (RegQueryValueEx(key, valueName, IntPtr.Zero, out var type, null, ref size) != 0 || size == 0 ||
                type is not (RegSz or RegExpandSz))
                return null;
            var data = new byte[size];
            if (RegQueryValueEx(key, valueName, IntPtr.Zero, out _, data, ref size) != 0) return null;
            return Encoding.Unicode.GetString(data).TrimEnd('\0');
        }
        finally { RegCloseKey(key); }
    }

    private static long? ReadRegistryQwordOrDword(string subKey, string valueName)
    {
        if (RegOpenKeyEx(HkeyLocalMachine, subKey, 0, KeyRead, out var key) != 0) return null;
        try
        {
            uint size = 0;
            if (RegQueryValueEx(key, valueName, IntPtr.Zero, out var type, null, ref size) != 0 || size == 0)
                return null;
            var data = new byte[size];
            if (RegQueryValueEx(key, valueName, IntPtr.Zero, out _, data, ref size) != 0) return null;
            if ((type == RegQword || type == RegBinary) && data.Length >= 8)
                return BitConverter.ToInt64(data, 0);
            if ((type == RegDword || type == RegBinary) && data.Length >= 4)
                return BitConverter.ToUInt32(data, 0);
            return null;
        }
        finally { RegCloseKey(key); }
    }

    private static readonly IntPtr HkeyLocalMachine = new(unchecked((int)0x80000002));
    private const uint KeyRead = 0x20019;
    private const uint RegSz = 1;
    private const uint RegExpandSz = 2;
    private const uint RegBinary = 3;
    private const uint RegDword = 4;
    private const uint RegQword = 11;

    [StructLayout(LayoutKind.Sequential)]
    private struct MemoryStatusEx
    {
        public uint Length, Load;
        public ulong TotalPhysical, AvailablePhysical, TotalPageFile, AvailablePageFile,
            TotalVirtual, AvailableVirtual, AvailableExtendedVirtual;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GlobalMemoryStatusEx(ref MemoryStatusEx information);

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode)]
    private static extern int RegOpenKeyEx(IntPtr hKey, string subKey, uint options, uint samDesired, out IntPtr phkResult);

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode)]
    private static extern int RegEnumKeyEx(IntPtr hKey, uint index, [Out] char[] lpName, ref uint lpcchName,
        IntPtr lpReserved, IntPtr lpClass, IntPtr lpcchClass, IntPtr lpftLastWriteTime);

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode)]
    private static extern int RegQueryValueEx(IntPtr hKey, string valueName, IntPtr lpReserved, out uint lpType,
        [Out] byte[]? lpData, ref uint lpcbData);

    [DllImport("advapi32.dll")]
    private static extern int RegCloseKey(IntPtr hKey);
}
