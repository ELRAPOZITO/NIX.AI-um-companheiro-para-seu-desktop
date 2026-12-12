using System.Net;
using System.Text.Json;

namespace NixCode;

public sealed record WebResult(string Title, Uri Url);

public static class WebResearch
{
    private static readonly HttpClient Http = new(new HttpClientHandler
    {
        AllowAutoRedirect = false, UseCookies = false
    }) { Timeout = TimeSpan.FromSeconds(20), MaxResponseContentBufferSize = 256_000 };

    public static Uri SearchUri(string query, bool english)
    {
        if (string.IsNullOrWhiteSpace(query) || query.Length > 200 || query.Any(char.IsControl))
            throw new ArgumentException("Digite uma consulta pública de até 200 caracteres.");
        var site = english ? "en.wikipedia.org" : "pt.wikipedia.org";
        return new($"https://{site}/w/api.php?action=query&list=search&srnamespace=0&srprop=&srlimit=5&format=json&formatversion=2&srsearch={Uri.EscapeDataString(query.Trim())}");
    }

    public static async Task<IReadOnlyList<WebResult>> SearchAsync(string query, bool english, CancellationToken ct)
    {
        var uri = SearchUri(query, english);
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.UserAgent.ParseAdd("NIX-Code/1.0 (https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop)");
        using var response = await Http.SendAsync(request, ct);
        if (response.StatusCode == HttpStatusCode.TooManyRequests)
            throw new IOException("A Wikipédia limitou temporariamente a busca.");
        if (!response.IsSuccessStatusCode)
            throw new IOException($"A busca respondeu HTTP {(int)response.StatusCode}.");
        using var json = JsonDocument.Parse(await response.Content.ReadAsByteArrayAsync(ct));
        return ReadResults(json.RootElement, uri.Host);
    }

    public static IReadOnlyList<WebResult> ReadResults(JsonElement json, string site)
    {
        if (site is not ("pt.wikipedia.org" or "en.wikipedia.org"))
            throw new ArgumentException("Origem de pesquisa inválida.");
        if (!json.TryGetProperty("query", out var query) || !query.TryGetProperty("search", out var search) ||
            search.ValueKind != JsonValueKind.Array)
            throw new IOException("A Wikipédia não retornou resultados no formato esperado.");
        var results = new List<WebResult>();
        foreach (var entry in search.EnumerateArray().Take(5))
        {
            if (!entry.TryGetProperty("pageid", out var id) || !id.TryGetInt64(out var page) || page < 1 ||
                !entry.TryGetProperty("title", out var title) || title.ValueKind != JsonValueKind.String)
                continue;
            var label = title.GetString();
            if (!string.IsNullOrWhiteSpace(label))
                results.Add(new(ToolRegistry.Fit(label, 180), new Uri($"https://{site}/?curid={page}")));
        }
        return results;
    }
}
