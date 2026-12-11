using System.Text;
using System.Text.Json;

namespace NixCode;

public static class ChatStreaming
{
    public static async Task<Reply> ReadAsync(Stream stream, Action<string> observed, CancellationToken ct)
    {
        using var reader = new StreamReader(stream, Encoding.UTF8, leaveOpen: true);
        var buffer = new char[4096];
        var line = new StringBuilder();
        var data = new StringBuilder();
        var body = new StringBuilder();
        int? tokens = null;
        double? rate = null;
        var consumed = 0;
        var done = false;
        var finished = false;
        while (!done)
        {
            var count = await reader.ReadAsync(buffer.AsMemory(), ct);
            if (count == 0) break;
            consumed += count;
            if (consumed > 3_000_000) throw new InvalidDataException("O streaming excedeu o limite.");
            for (var i = 0; i < count && !done; i++)
            {
                var c = buffer[i];
                if (c == '\r') continue;
                if (c == '\n') ReadLine();
                else line.Append(c);
                if (line.Length > 65_536 || data.Length > 131_072)
                    throw new InvalidDataException("Evento de streaming muito grande.");
            }
        }
        if (!done && line.Length > 0) ReadLine();
        Process();
        if (body.Length == 0 || !(done || finished))
            throw new InvalidDataException("O servidor encerrou o streaming sem concluir a resposta.");
        return new(body.ToString(), rate, tokens);

        void ReadLine()
        {
            if (line.Length == 0) Process();
            else
            {
                var value = line.ToString();
                line.Clear();
                if (value.StartsWith("data:", StringComparison.Ordinal)) data.AppendLine(value[5..].TrimStart(' '));
            }
        }

        void Process()
        {
            if (data.Length == 0 || done) return;
            var message = data.ToString().TrimEnd();
            data.Clear();
            if (message == "[DONE]") { done = true; return; }
            using var json = JsonDocument.Parse(message);
            var root = json.RootElement;
            if (root.TryGetProperty("error", out _)) throw new IOException("O servidor interrompeu a geração.");
            if (root.TryGetProperty("usage", out var usage) && usage.ValueKind == JsonValueKind.Object &&
                usage.TryGetProperty("completion_tokens", out var completion) && completion.TryGetInt32(out var number))
                tokens = number;
            if (root.TryGetProperty("timings", out var timing) && timing.ValueKind == JsonValueKind.Object &&
                timing.TryGetProperty("predicted_per_second", out var predicted) && predicted.TryGetDouble(out var speed))
                rate = speed;
            if (!root.TryGetProperty("choices", out var choices) || choices.ValueKind != JsonValueKind.Array ||
                choices.GetArrayLength() == 0) return;
            var choice = choices[0];
            if (choice.TryGetProperty("finish_reason", out var finish) && finish.ValueKind == JsonValueKind.String)
            {
                var reason = finish.GetString();
                if (reason == "content_filter")
                    throw new IOException("O provedor filtrou a resposta.");
                if (reason == "length")
                    throw new IOException("A geração atingiu o limite antes de concluir a resposta.");
                finished = true;
            }
            if (!choice.TryGetProperty("delta", out var delta) ||
                !delta.TryGetProperty("content", out var token) || token.ValueKind != JsonValueKind.String) return;
            var added = token.GetString()!;
            if (body.Length + added.Length > 16_000) throw new InvalidDataException("Resposta muito longa.");
            body.Append(added);
            if (added.Length > 0) observed(added);
        }
    }

    public static string AnswerPrefix(string raw)
    {
        var span = raw.AsSpan().TrimStart();
        if (span.Length == 0 || span[0] != '{') return "";
        span = span[1..].TrimStart();
        const string key = "\"answer\"";
        if (!span.StartsWith(key, StringComparison.Ordinal)) return "";
        span = span[key.Length..].TrimStart();
        if (span.Length == 0 || span[0] != ':') return "";
        span = span[1..].TrimStart();
        if (span.Length == 0 || span[0] != '"') return "";
        var usable = 1;
        for (var i = 1; i < span.Length; i++)
        {
            var c = span[i];
            if (c == '"' || char.IsControl(c)) break;
            if (c == '\\')
            {
                if (++i >= span.Length) break;
                if (span[i] == 'u')
                {
                    i += 4;
                    if (i >= span.Length) break;
                }
            }
            usable = i + 1;
        }
        try { return JsonSerializer.Deserialize<string>(span[..usable].ToString() + "\"") ?? ""; }
        catch (JsonException) { return ""; }
    }
}
