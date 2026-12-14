using System.Text;
using System.Text.Json;
using NixCode;

Console.InputEncoding = Encoding.UTF8;
Console.OutputEncoding = new UTF8Encoding(false);
await using var bridge = new CompanionBridge();
await bridge.ListenAsync();

sealed record ChatRequest(string Op, int Id, string? Mode, Message[]? Messages, string? Runtime, string? Model,
    string? GeminiKey, string? NixCloudToken, string? NixCloudUrl, int? GpuLayers, string? DataDir,
    string? AssetName, bool? UseVulkan);

sealed class CompanionBridge : IAsyncDisposable
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private const string AmberPrompt = """
        Você é a Amber, companheira pessoal do NIX. Responda no idioma do usuário, com um tom acolhedor,
        curioso e claro. Use sua voz no feminino quando falar de si. Seja objetiva quando a tarefa pedir.
        Você está no modo de conversa e não tem ferramentas. Seja honesta sobre o que consegue fazer.
        """;
    private readonly LlamaHost host = new();
    private IIntelligence? localEngine;
    private (string Runtime, string Model, int GpuLayers)? loaded;
    private Task? running;
    private CancellationTokenSource? cancellation;
    private int activeId;
    private Task? downloading;
    private CancellationTokenSource? downloadCancellation;
    private int downloadId;

    public async Task ListenAsync()
    {
        while (await Console.In.ReadLineAsync() is { } line)
        {
            if (line.Length > 180_000) continue;
            ChatRequest? request;
            try { request = JsonSerializer.Deserialize<ChatRequest>(line, Json); }
            catch (JsonException) { continue; }
            if (request is null || request.Id < 1) continue;
            if (request.Op == "hardware")
            {
                try
                {
                    var store = StoreRuntime.Detect("NIX Amber", request.DataDir);
                    var report = HardwareAdvisor.Analyze(store.DataRoot);
                    EmitPayload(request.Id, "hardware", new
                    {
                        report.Hardware,
                        report.Models,
                        report.RecommendedModelName,
                        report.FastModelName,
                        report.MaxModelName,
                        report.Summary,
                        distribution = store,
                    });
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException)
                {
                    Emit(request.Id, "error", "Não foi possível ler o hardware deste computador.");
                }
                continue;
            }
            if (request.Op == "delete_model")
            {
                try
                {
                    var store = StoreRuntime.Detect("NIX Amber", request.DataDir);
                    var removed = StoreRuntime.DeleteDownloadedModel(store.ModelsDirectory, request.AssetName ?? "");
                    var refreshed = StoreRuntime.Detect("NIX Amber", request.DataDir);
                    EmitPayload(request.Id, "delete_done", new { removed, distribution = refreshed });
                }
                catch (Exception ex) when (ex is ArgumentException or IOException or UnauthorizedAccessException)
                {
                    Emit(request.Id, "error", ex.Message);
                }
                continue;
            }
            if (request.Op == "download_cancel" && downloadId == request.Id)
            {
                downloadCancellation?.Cancel();
                continue;
            }
            if (request.Op == "download")
            {
                if (downloading is { IsCompleted: false })
                {
                    Emit(request.Id, "error", "Já existe um download em andamento.");
                    continue;
                }
                downloadCancellation?.Dispose();
                downloadCancellation = new CancellationTokenSource();
                downloadId = request.Id;
                downloading = DownloadAsync(request, downloadCancellation.Token);
                continue;
            }
            if (request.Op == "cancel" && activeId == request.Id)
            {
                cancellation?.Cancel();
                continue;
            }
            if (request.Op != "send") continue;
            if (running is { IsCompleted: false })
            {
                Emit(request.Id, "error", "Ainda há uma resposta em andamento.");
                continue;
            }
            cancellation?.Dispose();
            cancellation = new CancellationTokenSource();
            activeId = request.Id;
            running = ReplyAsync(request, cancellation.Token);
        }
    }

    private async Task DownloadAsync(ChatRequest request, CancellationToken ct)
    {
        try
        {
            var store = StoreRuntime.Detect("NIX Amber", request.DataDir);
            var folder = store.DataRoot;
            var useVulkan = request.UseVulkan ?? HardwareAdvisor.Detect(folder).RecommendedBackend == "vulkan";

            string? runtimePath = request.Runtime;
            if (string.IsNullOrWhiteSpace(runtimePath) || !File.Exists(runtimePath))
            {
                if (store.PreferredBundledRuntime(useVulkan) is { } bundled)
                {
                    runtimePath = bundled;
                }
                else if (!store.AllowRuntimeExecutableDownload)
                {
                    throw new IOException("Na edição Microsoft Store, o runtime llama.cpp deve estar embutido no pacote MSIX.");
                }
                else
                {
                    EmitProgress(request.Id, "download_progress", useVulkan ? "Baixando llama.cpp (Vulkan GPU)…" : "Baixando llama.cpp (CPU)…", 0);
                    var progress = new Progress<int>(p => EmitProgress(request.Id, "download_progress",
                        useVulkan ? $"Baixando llama.cpp Vulkan… {p}%" : $"Baixando llama.cpp CPU… {p}%", p));
                    runtimePath = await Downloads.GetLlamaAsync(folder, useVulkan, progress, ct);
                }
            }

            string? modelPath = null;
            if (!string.IsNullOrWhiteSpace(request.AssetName))
            {
                var asset = Downloads.Models.FirstOrDefault(m =>
                    m.Name.Equals(request.AssetName, StringComparison.OrdinalIgnoreCase))
                    ?? throw new ArgumentException("Modelo não encontrado no catálogo verificado.");
                EmitProgress(request.Id, "download_progress", $"Baixando {asset.Name}… 0%", 0);
                var progress = new Progress<int>(p => EmitProgress(request.Id, "download_progress",
                    $"Baixando {asset.Name}… {p}%", p));
                modelPath = await Downloads.GetAsync(asset, store.ModelsDirectory, progress, ct);
            }

            EmitPayload(request.Id, "download_done", new { runtime = runtimePath, model = modelPath });
        }
        catch (OperationCanceledException)
        {
            Emit(request.Id, "cancelled", "Download pausado.");
        }
        catch (Exception ex) when (ex is IOException or HttpRequestException or ArgumentException or UnauthorizedAccessException)
        {
            Emit(request.Id, "error", ex.Message);
        }
    }

    private async Task ReplyAsync(ChatRequest request, CancellationToken userCancellation)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(userCancellation);
        timeout.CancelAfter(TimeSpan.FromMinutes(4));
        var ct = timeout.Token;
        var cloud = request.GeminiKey is not null || request.NixCloudToken is not null;
        try
        {
            if (request.Mode is not ("ai" or "amber") || request.Messages is not { Length: >= 1 and <= 20 }
                || request.Messages[^1]?.Role != "user" || request.Messages.Any(message => message is null
                    || message.Role is not ("user" or "assistant") || string.IsNullOrWhiteSpace(message.Content)
                    || message.Content.Length > 12_000)
                || request.Messages.Sum(message => message.Content.Length) > 20_000)
                throw new ArgumentException("A conversa excedeu o limite desta sessão.");

            var engine = await GetEngineAsync(request, ct);
            Emit(request.Id, "thinking");
            var prompt = request.Mode == "amber" ? AmberPrompt : Agent.CompanionPrompt;
            var length = 0;
            var reply = engine is IStreamingIntelligence streaming
                ? await streaming.AskStreamingAsync(prompt, request.Messages, delta =>
                {
                    if ((length += delta.Length) > 12_000) throw new InvalidDataException();
                    Emit(request.Id, "delta", delta);
                }, ct)
                : await engine.AskAsync(prompt, request.Messages, ct);
            ct.ThrowIfCancellationRequested();
            if (string.IsNullOrWhiteSpace(reply.Text) || reply.Text.Length > 12_000)
                throw new InvalidDataException();
            Emit(request.Id, "done", reply.Text);
        }
        catch (OperationCanceledException)
        {
            Emit(request.Id, userCancellation.IsCancellationRequested ? "cancelled" : "error",
                userCancellation.IsCancellationRequested ? null : cloud ? "O Gemini demorou para responder."
                    : "O modelo local demorou para responder.");
        }
        catch (GeminiApiException ex) { Emit(request.Id, "error", ex.Message); }
        catch (ArgumentException ex) { Emit(request.Id, "error", ex.Message); }
        catch (Exception ex) when (ex is IOException or HttpRequestException or JsonException or InvalidOperationException
            or InvalidDataException or UnauthorizedAccessException or System.ComponentModel.Win32Exception)
        {
            Emit(request.Id, "error", cloud ? "A conexão com o Gemini foi interrompida. Tente novamente."
                : "O modelo local não respondeu. Confira o runtime e o modelo selecionados.");
        }
    }

    private async Task<IIntelligence> GetEngineAsync(ChatRequest request, CancellationToken ct)
    {
        if (request.NixCloudToken is not null || request.GeminiKey is not null)
        {
            loaded = null;
            localEngine = null;
            await host.DisposeAsync();
            if (request.NixCloudToken is { } token)
            {
                if (!ValidCredential(token, 1024) || !Uri.TryCreate(request.NixCloudUrl, UriKind.Absolute, out var origin)
                    || origin.AbsolutePath != "/" || origin.UserInfo.Length != 0 || origin.Query.Length != 0
                    || origin.Fragment.Length != 0 || !(
                        origin.Scheme == "https" && origin.IsDefaultPort && origin.Host.EndsWith(".workers.dev", StringComparison.Ordinal)
                        || origin.Scheme == "http" && origin.Host == "127.0.0.1"))
                    throw new GeminiApiException("A configuração do NIX Cloud não é válida.");
                return new GeminiChat(token, gateway: new Uri(origin, "v1/chat/stream"));
            }
            var key = request.GeminiKey!;
            if (!ValidCredential(key, 512)) throw new GeminiApiException("Confira a chave do Gemini em Inteligência.");
            return new GeminiChat(key);
        }
        // A configuração de um servidor de desenvolvimento fica no processo pai.
        if (Environment.GetEnvironmentVariable("NIX_CHAT_ENDPOINT") is { Length: > 0 } address &&
            Environment.GetEnvironmentVariable("NIX_CHAT_MODEL") is { Length: > 0 } modelId)
        {
            if (!Uri.TryCreate(address, UriKind.Absolute, out var uri) || uri.Scheme != "http" ||
                uri.Host is not ("127.0.0.1" or "[::1]") || modelId.Length > 180)
                throw new ArgumentException("Informe um servidor de conversa no endereço local do computador.");
            return new ChatApi(ChatApi.Validate(uri), modelId);
        }
        var runtimePath = request.Runtime;
        if (string.IsNullOrWhiteSpace(runtimePath) || !File.Exists(runtimePath))
        {
            var store = StoreRuntime.Detect("NIX Amber", request.DataDir);
            var preferVulkan = HardwareAdvisor.Detect(store.DataRoot).RecommendedBackend == "vulkan";
            runtimePath = store.PreferredBundledRuntime(preferVulkan);
        }
        if (string.IsNullOrWhiteSpace(runtimePath) || string.IsNullOrWhiteSpace(request.Model))
            throw new ArgumentException("Selecione um runtime llama.cpp e um modelo GGUF em Inteligência.");
        var runtimeDir = Path.GetDirectoryName(runtimePath) ?? "";
        var runtimeHasVulkan = File.Exists(Path.Combine(runtimeDir, "ggml-vulkan.dll"));
        var gpuLayers = request.GpuLayers is >= 0 and <= 200
            ? request.GpuLayers.Value
            : runtimeHasVulkan ? HardwareAdvisor.Detect().RecommendedGpuLayers : 0;
        var selection = (Runtime: runtimePath, Model: request.Model, GpuLayers: gpuLayers);
        if (loaded == selection && localEngine is not null) return localEngine;
        Emit(request.Id, "loading");
        loaded = null;
        localEngine = null;
        (localEngine, _) = await host.StartAsync(selection.Runtime, selection.Model, gpuLayers, ct);
        loaded = selection;
        return localEngine;
    }

    private static bool ValidCredential(string value, int maximum) =>
        value.Length >= 20 && value.Length <= maximum
        && value.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '-' or '_');

    private static void Emit(int id, string kind, string? text = null) =>
        Console.WriteLine(JsonSerializer.Serialize(new { id, kind, text }, Json));

    private static void EmitProgress(int id, string kind, string text, int percent) =>
        Console.WriteLine(JsonSerializer.Serialize(new { id, kind, text, percent }, Json));

    private static void EmitPayload(int id, string kind, object data) =>
        Console.WriteLine(JsonSerializer.Serialize(new { id, kind, data }, Json));

    public async ValueTask DisposeAsync()
    {
        cancellation?.Cancel();
        downloadCancellation?.Cancel();
        if (running is not null) await running;
        if (downloading is not null) await downloading;
        cancellation?.Dispose();
        downloadCancellation?.Dispose();
        await host.DisposeAsync();
    }
}
