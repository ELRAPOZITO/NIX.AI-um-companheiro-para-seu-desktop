using System.Runtime.InteropServices;

namespace NixCode;

public sealed record DownloadedModelInfo(string Name, string FullPath, long SizeBytes);

public sealed record StoreRuntimeInfo(
    string Channel,
    bool IsPackagedMsix,
    string? PackageFullName,
    string? PackageFamilyName,
    string InstallRoot,
    string DataRoot,
    string ModelsDirectory,
    string? BundledVulkanRuntimePath,
    string? BundledCpuRuntimePath,
    bool AllowRuntimeExecutableDownload,
    bool UpdatesManagedByStore,
    string UpdateChannelLabel,
    DownloadedModelInfo[] DownloadedModels,
    long TotalModelsBytes)
{
    public string? PreferredBundledRuntime(bool preferVulkan) =>
        preferVulkan
            ? BundledVulkanRuntimePath ?? BundledCpuRuntimePath
            : BundledCpuRuntimePath ?? BundledVulkanRuntimePath;
}

public static class StoreRuntime
{
    private const int AppModelErrorNoPackage = 15700;
    private const int ErrorInsufficientBuffer = 122;

    public static StoreRuntimeInfo Detect(string? appDataFolderName = null, string? customDataRoot = null, string? customInstallRoot = null)
    {
        var packageFullName = OperatingSystem.IsWindows() ? QueryCurrentPackageFullName() : null;
        var packageFamilyName = OperatingSystem.IsWindows() ? QueryCurrentPackageFamilyName() : null;
        var isPackaged = !string.IsNullOrWhiteSpace(packageFullName);
        var installRoot = Path.GetFullPath(string.IsNullOrWhiteSpace(customInstallRoot) ? AppContext.BaseDirectory : customInstallRoot);

        string dataRoot;
        if (!string.IsNullOrWhiteSpace(customDataRoot) && Path.IsPathFullyQualified(customDataRoot))
        {
            dataRoot = Path.GetFullPath(customDataRoot);
        }
        else
        {
            var envOverride = Environment.GetEnvironmentVariable("NIX_CODE_DATA_HOME");
            if (!string.IsNullOrWhiteSpace(envOverride) && Path.IsPathFullyQualified(envOverride))
            {
                dataRoot = Path.GetFullPath(envOverride);
            }
            else
            {
                var folder = string.IsNullOrWhiteSpace(appDataFolderName) ? "NIX Amber" : appDataFolderName;
                dataRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), folder);
            }
        }

        // Garante que dados mutáveis jamais apontem para dentro da pasta somente-leitura de instalação (ex.: WindowsApps).
        if (IsInsideDirectory(dataRoot, installRoot))
        {
            dataRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                string.IsNullOrWhiteSpace(appDataFolderName) ? "NIX Amber" : appDataFolderName);
        }

        return Inspect(isPackaged, packageFullName, packageFamilyName, installRoot, dataRoot);
    }

    public static StoreRuntimeInfo Inspect(
        bool isPackagedMsix,
        string? packageFullName,
        string? packageFamilyName,
        string installRoot,
        string dataRoot)
    {
        var fullInstall = Path.GetFullPath(installRoot);
        var fullData = Path.GetFullPath(dataRoot);
        var modelsDir = Path.Combine(fullData, "models");

        var bundledVulkan = FindBundledRuntime(fullInstall, "llama-vulkan");
        var bundledCpu = FindBundledRuntime(fullInstall, "llama-cpu");
        var downloaded = ListDownloadedModels(modelsDir);
        var totalBytes = downloaded.Sum(m => m.SizeBytes);

        return new(
            Channel: isPackagedMsix ? "microsoft-store" : "standalone",
            IsPackagedMsix: isPackagedMsix,
            PackageFullName: isPackagedMsix ? packageFullName : null,
            PackageFamilyName: isPackagedMsix ? packageFamilyName : null,
            InstallRoot: fullInstall,
            DataRoot: fullData,
            ModelsDirectory: modelsDir,
            BundledVulkanRuntimePath: bundledVulkan,
            BundledCpuRuntimePath: bundledCpu,
            AllowRuntimeExecutableDownload: !isPackagedMsix,
            UpdatesManagedByStore: isPackagedMsix,
            UpdateChannelLabel: isPackagedMsix
                ? "Microsoft Store (atualizações automáticas pela Loja)"
                : "Edição Standalone (instalador independente)",
            DownloadedModels: downloaded,
            TotalModelsBytes: totalBytes);
    }

    public static DownloadedModelInfo[] ListDownloadedModels(string modelsDirectory)
    {
        if (!Directory.Exists(modelsDirectory)) return [];
        var list = new List<DownloadedModelInfo>();
        try
        {
            foreach (var file in Directory.EnumerateFiles(modelsDirectory, "*.gguf", SearchOption.TopDirectoryOnly))
            {
                var info = new FileInfo(file);
                if (info.Exists && info.Length > 0)
                    list.Add(new(info.Name, info.FullName, info.Length));
            }
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        return list.OrderBy(m => m.Name, StringComparer.OrdinalIgnoreCase).ToArray();
    }

    public static bool DeleteDownloadedModel(string modelsDirectory, string fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName) ||
            fileName.Contains(Path.DirectorySeparatorChar) ||
            fileName.Contains(Path.AltDirectorySeparatorChar) ||
            fileName.Contains("..", StringComparison.Ordinal) ||
            !fileName.EndsWith(".gguf", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Nome de arquivo GGUF inválido.");

        var root = Path.GetFullPath(modelsDirectory);
        var target = Path.GetFullPath(Path.Combine(root, fileName));
        if (!IsInsideDirectory(target, root))
            throw new ArgumentException("Caminho fora da pasta de modelos.");
        if (!File.Exists(target)) return false;
        File.Delete(target);
        return true;
    }

    private static string? FindBundledRuntime(string startDir, string variantFolder)
    {
        var dir = new DirectoryInfo(startDir);
        for (var depth = 0; depth < 6 && dir is not null; depth++, dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "runtimes", variantFolder, "llama-server.exe");
            if (File.Exists(candidate)) return candidate;
        }
        return null;
    }

    private static bool IsInsideDirectory(string candidatePath, string rootPath)
    {
        var root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(rootPath)) + Path.DirectorySeparatorChar;
        var candidate = Path.GetFullPath(candidatePath);
        return candidate.StartsWith(root, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(Path.TrimEndingDirectorySeparator(candidate), Path.TrimEndingDirectorySeparator(root), StringComparison.OrdinalIgnoreCase);
    }

    private static string? QueryCurrentPackageFullName()
    {
        uint length = 0;
        var rc = GetCurrentPackageFullName(ref length, null);
        if (rc == AppModelErrorNoPackage || rc != ErrorInsufficientBuffer || length == 0) return null;
        var buffer = new char[length];
        rc = GetCurrentPackageFullName(ref length, buffer);
        return rc == 0 ? new string(buffer, 0, Math.Max(0, (int)length - 1)).TrimEnd('\0') : null;
    }

    private static string? QueryCurrentPackageFamilyName()
    {
        uint length = 0;
        var rc = GetCurrentPackageFamilyName(ref length, null);
        if (rc == AppModelErrorNoPackage || rc != ErrorInsufficientBuffer || length == 0) return null;
        var buffer = new char[length];
        rc = GetCurrentPackageFamilyName(ref length, buffer);
        return rc == 0 ? new string(buffer, 0, Math.Max(0, (int)length - 1)).TrimEnd('\0') : null;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = false)]
    private static extern int GetCurrentPackageFullName(ref uint packageFullNameLength, [Out] char[]? packageFullName);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = false)]
    private static extern int GetCurrentPackageFamilyName(ref uint packageFamilyNameLength, [Out] char[]? packageFamilyName);
}
