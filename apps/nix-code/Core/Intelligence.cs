using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace NixCode;

public sealed record Reply(string Text, double? TokensPerSecond, int? GeneratedTokens);
public interface IIntelligence
{
    Task<Reply> AskAsync(string system, IReadOnlyList<Message> messages, CancellationToken cancellation);
}
public interface IStreamingIntelligence : IIntelligence
{
    Task<Reply> AskStreamingAsync(string system, IReadOnlyList<Message> messages, Action<string> delta,
        CancellationToken cancellation);
}

public sealed record Message(string Role, string Content);

public sealed class ChatApi(Uri baseUri, string model, string? key = null) : IStreamingIntelligence
{
    public static readonly Uri OpenCodeGo = new("https://opencode.ai/inference/go/openai/v1/");
    private readonly Uri endpoint = new(Validate(baseUri), "chat/completions");
    private static readonly HttpClient Http = new(new HttpClientHandler
    {
        AllowAutoRedirect = false, UseCookies = false, UseProxy = false
    }) { Timeout = Timeout.InfiniteTimeSpan, MaxResponseContentBufferSize = 1_048_576 };

    public static Uri Validate(Uri uri)
    {
        if (!uri.IsAbsoluteUri || uri.UserInfo.Length != 0 || uri.Fragment.Length != 0 ||
            uri.Query.Length != 0 || uri.Scheme is not ("https" or "http") ||
            (uri.Scheme == "http" && !uri.IsLoopback))
            throw new ArgumentException("Use HTTPS ou um endereço HTTP local, sem query ou credenciais na URL.");
        return new Uri(uri.AbsoluteUri.TrimEnd('/') + "/");
    }

    public Task<Reply> AskAsync(string system, IReadOnlyList<Message> messages, CancellationToken cancellation) =>
        RequestAsync(system, messages, null, cancellation);

    public Task<Reply> AskStreamingAsync(string system, IReadOnlyList<Message> messages, Action<string> delta,
        CancellationToken cancellation) => RequestAsync(system, messages, delta, cancellation);

    private async Task<Reply> RequestAsync(string system, IReadOnlyList<Message> messages, Action<string>? delta,
        CancellationToken cancellation)
    {
        if (string.IsNullOrWhiteSpace(model) || model.Length > 180)
            throw new ArgumentException("Selecione um modelo.");
        using var request = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = JsonContent.Create(new
            {
                model, stream = delta is not null, temperature = 0.15, max_tokens = 1536,
                messages = messages.Prepend(new Message("system", system)).Select(m => new { role = m.Role, content = m.Content }),
            })
        };
        if (!string.IsNullOrEmpty(key))
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
        using var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellation);
        if (!response.IsSuccessStatusCode)
            throw new IOException($"O servidor de inteligência respondeu HTTP {(int)response.StatusCode}.");
        if (delta is not null && string.Equals(response.Content.Headers.ContentType?.MediaType,
            "text/event-stream", StringComparison.OrdinalIgnoreCase))
        {
            await using var events = await response.Content.ReadAsStreamAsync(cancellation);
            return await ChatStreaming.ReadAsync(events, delta, cancellation);
        }
        await response.Content.LoadIntoBufferAsync(1_048_576, cancellation);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsByteArrayAsync(cancellation));
        var root = doc.RootElement;
        if (!root.TryGetProperty("choices", out var choices) || choices.GetArrayLength() == 0 ||
            !choices[0].GetProperty("message").TryGetProperty("content", out var content) ||
            content.ValueKind != JsonValueKind.String)
            throw new InvalidDataException("O servidor não enviou uma resposta textual.");
        var tokens = root.TryGetProperty("usage", out var usage) &&
            usage.TryGetProperty("completion_tokens", out var count) ? count.GetInt32() : (int?)null;
        var rate = root.TryGetProperty("timings", out var timings) &&
            timings.TryGetProperty("predicted_per_second", out var speed) ? speed.GetDouble() : (double?)null;
        return new(content.GetString()!, rate, tokens);
    }
}

public sealed class LlamaHost : IAsyncDisposable
{
    private Process? process;
    private Task? drain;
    private readonly string key = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24));
    public long? PeakWorkingSetBytes
    {
        get
        {
            if (process is null || process.HasExited) return null;
            process.Refresh();
            return process.PeakWorkingSet64;
        }
    }

    public async Task<(IIntelligence Engine, bool UsedCpuFallback)> StartAsync(string executable, string modelPath,
        int gpuLayers, CancellationToken cancellation)
    {
        if (!Path.IsPathFullyQualified(executable) || !File.Exists(executable) ||
            !Path.GetFileName(executable).Equals("llama-server.exe", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Selecione o llama-server.exe da distribuição oficial.");
        if (!Path.IsPathFullyQualified(modelPath) || !Path.GetExtension(modelPath).Equals(".gguf", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Selecione um modelo GGUF.");
        using (var model = File.OpenRead(modelPath))
        {
            var magic = new byte[4];
            model.ReadExactly(magic);
            if (!magic.AsSpan().SequenceEqual("GGUF"u8))
                throw new IOException("Cabeçalho GGUF inválido.");
        }
        await DisposeAsync();
        try
        {
            return (await StartOneAsync(executable, modelPath, gpuLayers, cancellation), false);
        }
        catch (IOException) when (gpuLayers > 0 && !cancellation.IsCancellationRequested)
        {
            await DisposeAsync();
            return (await StartOneAsync(executable, modelPath, 0, cancellation), true);
        }
    }

    private async Task<IIntelligence> StartOneAsync(string executable, string modelPath, int layers, CancellationToken ct)
    {
        var port = ReservePort();
        var root = new Uri($"http://127.0.0.1:{port}/");
        var args = new[] { "--model", modelPath, "--host", "127.0.0.1", "--port", port.ToString(),
            "--api-key", key, "--ctx-size", "8192", "--parallel", "1", "--alias", "nix-local",
            "--n-gpu-layers", layers.ToString(), "--threads", Math.Clamp(Environment.ProcessorCount / 2, 1, 8).ToString(),
            "--reasoning-budget", "0" };
        process = Process.Start(ProcessRunner.StartInfo(new(executable, args, Path.GetDirectoryName(executable)!)))
            ?? throw new IOException("Não foi possível abrir o backend local.");
        drain = Task.WhenAll(DrainAsync(process.StandardOutput), DrainAsync(process.StandardError));
        using var http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseProxy = false })
            { Timeout = TimeSpan.FromSeconds(1) };
        http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", key);
        try
        {
            var until = Stopwatch.StartNew();
            while (until.Elapsed < TimeSpan.FromSeconds(45) && !process.HasExited)
            {
                ct.ThrowIfCancellationRequested();
                try
                {
                    using var response = await http.GetAsync(new Uri(root, "v1/models"), ct);
                    if (response.IsSuccessStatusCode)
                        return new ChatApi(new Uri(root, "v1/"), "nix-local", key);
                }
                catch (HttpRequestException) { }
                catch (OperationCanceledException) when (!ct.IsCancellationRequested) { }
                await Task.Delay(300, ct);
            }
            throw new IOException("O llama.cpp não carregou o modelo. Confira o runtime, o GGUF e a memória disponível.");
        }
        catch
        {
            await DisposeAsync();
            throw;
        }
    }

    private static async Task DrainAsync(StreamReader output)
    {
        var buffer = new char[4096];
        while (await output.ReadAsync(buffer) > 0) { }
    }

    private static int ReservePort()
    {
        using var listener = new System.Net.Sockets.TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        return ((IPEndPoint)listener.LocalEndpoint).Port;
    }

    public async ValueTask DisposeAsync()
    {
        if (process is null)
            return;
        ProcessRunner.TryStop(process);
        try
        {
            await process.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(3));
            if (drain is not null) await drain.WaitAsync(TimeSpan.FromSeconds(1));
        }
        catch (TimeoutException) { }
        catch (IOException) { }
        finally { process.Dispose(); process = null; drain = null; }
    }
}
