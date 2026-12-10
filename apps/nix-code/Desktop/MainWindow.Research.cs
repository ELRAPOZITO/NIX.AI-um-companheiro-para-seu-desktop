namespace NixCode;

internal sealed partial class MainWindow
{
    private async Task SearchFromComposerAsync()
    {
        if (job is not null || memory is null) return;
        var query = taskInput.Text.Trim();
        if (query.Length == 0)
        {
            taskInput.Focus();
            return;
        }
        await WorkAsync(async ct =>
        {
            WebResearch.SearchUri(query, en);
            SetState(new(Stage.Approval, L("Enviar apenas a consulta à Wikipédia?", "Send only this query to Wikipedia?")));
            if (!Confirm(new("web_search", "Wikipedia\n\n" + query, Risk.Network), ct))
            {
                SetState(new(Stage.Idle, L("Pesquisa recusada", "Search declined")));
                return;
            }
            BeginExchange(query);
            taskInput.Clear();
            var results = await RunResearchAsync(query, ct);
            var response = results.Count == 0 ? L("Nenhum artigo encontrado.", "No articles found.") :
                string.Join("\n\n", results.Select(result => result.Title + "\n" + result.Url.AbsoluteUri));
            EndExchange(response);
            SetState(new(Stage.Completed, L("Pesquisa concluída", "Search completed")));
        });
    }

    private Task<IReadOnlyList<WebResult>> RunResearchAsync(string query, CancellationToken ct)
    {
        SetState(new(Stage.Online, L("Consultando fontes na Wikipédia", "Querying Wikipedia")));
        return WebResearch.SearchAsync(query, en, ct);
    }
}
