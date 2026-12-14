using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;

namespace NixCode;

public sealed record Asset(string Name, Uri Url, long Bytes, string Sha256);
public static class Downloads
{
    public const string LlamaTag = "b12992";
    private const string LlamaRelease = "https://github.com/ggml-org/llama.cpp/releases/download/" + LlamaTag + "/";
    public static readonly Asset Cpu = new("llama-b12992-bin-win-cpu-x64.zip",
        new(LlamaRelease + "llama-b12992-bin-win-cpu-x64.zip"), 25599639,
        "e190171986f3e623706d8b0dd50f1c77941cab9bf6ce8d9706bdfeb7d66db454");
    public static readonly Asset Vulkan = new("llama-b12992-bin-win-vulkan-x64.zip",
        new(LlamaRelease + "llama-b12992-bin-win-vulkan-x64.zip"), 38600227,
        "3ecc777fd8c24dc846a7d6deafd16f8aac6b45fa87e2cdc4be46c27d08586ab2");
    public static readonly Asset[] Models =
    [
        new("Qwen3-0.6B-Q8_0.gguf", new("https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf"),
            639446688, "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031"),
        new("Qwen3-1.7B-Q8_0.gguf", new("https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/90862c4b9d2787eaed51d12237eafdfe7c5f6077/Qwen3-1.7B-Q8_0.gguf"),
            1834426016, "061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a"),
        new("Qwen3-4B-Instruct-2507-Q4_K_M.gguf", new("https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf"),
            2497281120, "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597"),
        new("Qwen3-8B-Q4_K_M.gguf", new("https://huggingface.co/Qwen/Qwen3-8B-GGUF/resolve/7c41481f57cb95916b40956ab2f0b139b296d974/Qwen3-8B-Q4_K_M.gguf"),
            5027783488, "d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785"),
        new("Qwen3-14B-Q4_K_M.gguf", new("https://huggingface.co/Qwen/Qwen3-14B-GGUF/resolve/530227a7d994db8eca5ab5ced2fb692b614357fd/Qwen3-14B-Q4_K_M.gguf"),
            9001752960, "500a8806e85ee9c83f3ae08420295592451379b4f8cf2d0f41c15dffeb6b81f0")
    ];
    private static readonly HttpClient Http = new() { Timeout = Timeout.InfiniteTimeSpan };

    public static async Task<string> GetAsync(Asset asset, string folder, IProgress<int>? progress, CancellationToken cancellation)
    {
        Directory.CreateDirectory(folder);
        var file = Path.Combine(folder, asset.Name);
        if (File.Exists(file) && await Matches(asset, file, cancellation)) return file;
        var partial = file + ".partial";
        var existing = File.Exists(partial) ? new FileInfo(partial).Length : 0L;
        if (existing == asset.Bytes && await Matches(asset, partial, cancellation))
        {
            File.Move(partial, file, true);
            return file;
        }
        if (existing >= asset.Bytes) existing = 0;
        using var request = new HttpRequestMessage(HttpMethod.Get, asset.Url);
        if (existing > 0) request.Headers.Range = new RangeHeaderValue(existing, null);
        using var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellation);
        response.EnsureSuccessStatusCode();
        var append = response.StatusCode == HttpStatusCode.PartialContent;
        if (append && (response.Content.Headers.ContentRange?.From != existing ||
            response.Content.Headers.ContentRange?.Length != asset.Bytes))
            throw new IOException("O servidor retornou uma faixa de bytes inesperada.");
        var written = append ? existing : 0;
        var percent = -1;
        await using (var output = new FileStream(partial, append ? FileMode.Append : FileMode.Create, FileAccess.Write,
                         FileShare.None, 131072, FileOptions.Asynchronous))
        await using (var input = await response.Content.ReadAsStreamAsync(cancellation))
        {
            var buffer = new byte[131072];
            int got;
            while ((got = await input.ReadAsync(buffer, cancellation)) != 0)
            {
                if (written + got > asset.Bytes) throw new IOException("Download maior que o esperado.");
                await output.WriteAsync(buffer.AsMemory(0, got), cancellation);
                written += got;
                var next = (int)(100L * written / asset.Bytes);
                if (next != percent) progress?.Report(percent = next);
            }
        }
        if (!await Matches(asset, partial, cancellation))
        {
            if (written >= asset.Bytes) File.Delete(partial);
            throw new IOException("O download não passou pela conferência de tamanho e SHA-256.");
        }
        File.Move(partial, file, true);
        return file;
    }

    public static async Task<bool> Matches(Asset asset, string path, CancellationToken ct)
    {
        await using var file = File.OpenRead(path);
        if (file.Length != asset.Bytes) return false;
        var hash = await SHA256.HashDataAsync(file, ct);
        return Convert.ToHexString(hash).Equals(asset.Sha256, StringComparison.OrdinalIgnoreCase);
    }

    public static async Task<string> GetLlamaAsync(string folder, bool vulkan, IProgress<int> progress,
        CancellationToken ct)
    {
        var asset = vulkan ? Vulkan : Cpu;
        var archive = await GetAsync(asset, Path.Combine(folder, "downloads"), progress, ct);
        var runtime = Path.Combine(folder, "runtimes", LlamaTag + (vulkan ? "-vulkan" : "-cpu") +
            "-" + Guid.NewGuid().ToString("N")[..8]);
        ct.ThrowIfCancellationRequested();
        Directory.CreateDirectory(runtime);
        await Task.Run(() => ZipFile.ExtractToDirectory(archive, runtime), ct);
        return Directory.EnumerateFiles(runtime, "llama-server.exe", SearchOption.AllDirectories).Single();
    }
}
