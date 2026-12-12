using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using NixCode;

sealed class GeminiApiException(string message) : IOException(message);

sealed class GeminiChat(string key, HttpClient? transport = null) : IStreamingIntelligence
{
    private static readonly Uri Endpoint = new(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse");
    private static readonly HttpClient Http = new(new HttpClientHandler
    {
        AllowAutoRedirect = false, UseCookies = false,
    }) { Timeout = Timeout.InfiniteTimeSpan };

    public Task<Reply> AskAsync(string system, IReadOnlyList<Message> messages, CancellationToken ct) =>
        AskStreamingAsync(system, messages, _ => { }, ct);

    public async Task<Reply> AskStreamingAsync(string system, IReadOnlyList<Message> messages, Action<string> delta,
        CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, Endpoint)
        {
            Content = JsonContent.Create(new
            {
                systemInstruction = new { parts = new[] { new { text = system } } },
                contents = messages.Select(message => new
                {
                    role = message.Role == "assistant" ? "model" : "user",
                    parts = new[] { new { text = message.Content } },
                }),
                generationConfig = new { maxOutputTokens = 2048 },
            }),
        };
        request.Headers.Add("x-goog-api-key", key);
        using var response = await (transport ?? Http).SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!response.IsSuccessStatusCode)
            throw new GeminiApiException(response.StatusCode switch
            {
                HttpStatusCode.BadRequest or HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden =>
                    "O Google recusou a solicitação. Confira a chave do Gemini e as permissões do projeto.",
                HttpStatusCode.TooManyRequests =>
                    "O Gemini atingiu o limite de uso. Aguarde um pouco e tente novamente.",
                HttpStatusCode.NotFound => "O Gemini 3.5 Flash-Lite está indisponível para este projeto.",
                _ => $"O Gemini respondeu com erro HTTP {(int)response.StatusCode}. Tente novamente.",
            });
        if (!string.Equals(response.Content.Headers.ContentType?.MediaType, "text/event-stream", StringComparison.OrdinalIgnoreCase))
            throw new GeminiApiException("O Google não retornou um fluxo de resposta do Gemini.");

        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var reader = new StreamReader(stream);
        var answer = new StringBuilder();
        string? finished = null;
        while (await reader.ReadLineAsync(ct) is { } line)
        {
            if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
            using var chunk = JsonDocument.Parse(line[5..].TrimStart());
            var body = chunk.RootElement;
            if (body.TryGetProperty("error", out _))
                throw new GeminiApiException("O Gemini interrompeu a resposta. Tente novamente.");
            if (!body.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0) continue;
            var candidate = candidates[0];
            if (candidate.TryGetProperty("finishReason", out var reason)) finished = reason.GetString();
            if (!candidate.TryGetProperty("content", out var content) || !content.TryGetProperty("parts", out var parts))
                continue;
            foreach (var part in parts.EnumerateArray())
            {
                if (part.TryGetProperty("thought", out var thought) && thought.ValueKind == JsonValueKind.True) continue;
                if (!part.TryGetProperty("text", out var value) || value.ValueKind != JsonValueKind.String) continue;
                var text = value.GetString()!;
                answer.Append(text);
                delta(text);
            }
        }
        if (answer.Length == 0 || finished is not ("STOP" or "MAX_TOKENS"))
            throw new GeminiApiException("O Gemini não retornou uma resposta completa. Tente reformular a mensagem.");
        return new Reply(answer.ToString(), null, null);
    }
}
