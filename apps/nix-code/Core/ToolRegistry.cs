using System.Text.Json;
using System.Text;

namespace NixCode;

public sealed record ToolSpec(string Name, string Purpose, Risk Risk, string[] Required);
public sealed record Approval(string Tool, string Detail, Risk Risk);
public sealed record ToolResult(string Output, bool Success = true, Change? Change = null);
public sealed record ToolCall(string Tool, IReadOnlyDictionary<string, string> Args);
public sealed record AgentDecision(string? Answer, ToolCall? Action, string? Plan);

public sealed class ToolRegistry(Workspace workspace, string? gitPath, string? distribution, Action<string>? terminal, bool english = false)
{
    public static readonly ToolSpec[] Specs =
    [
        new("list", "Lista arquivos de texto candidatos no workspace, até 300.", Risk.Read, []),
        new("read", "Lê um arquivo UTF-8 e devolve hash para edição. Conteúdo limitado.", Risk.Read, ["path"]),
        new("search", "Busca texto literal e devolve arquivos e linhas correspondentes.", Risk.Read, ["text"]),
        new("web_search", "Busca artigos públicos na Wikipédia sob autorização. Envie apenas a consulta pública solicitada.", Risk.Network, ["query"]),
        new("create", "Cria arquivo novo em pasta existente.", Risk.Write, ["path", "text"]),
        new("edit", "Substitui uma ocorrência exata. Use o hash de read e envie apenas o trecho alterado.", Risk.Write, ["path", "hash", "old", "new"]),
        new("mkdir", "Cria um diretório novo dentro de uma pasta existente.", Risk.Write, ["path"]),
        new("git", "Consulta status, diff, log ou branches, com aprovação.", Risk.Git, ["view"]),
        new("git_create_branch", "Cria uma branch local sem trocar de checkout, somente no perfil avançado.", Risk.Git, ["name"]),
        new("shell", "Propõe um comando local de desenvolvimento. Aprovação explícita a cada chamada.", Risk.Shell, ["command"]),
        new("verify", "Propõe um comando de teste do projeto e registra seu código de saída. Aprovação explícita.", Risk.Shell, ["command"]),
    ];
    public static string Contract => string.Join('\n', Specs.Select(tool =>
        $"- {tool.Name}({string.Join(", ", tool.Required)}) — {tool.Purpose}"));

    public static AgentDecision Parse(string answer)
    {
        answer = answer.Trim();
        if (answer.StartsWith("\u0060\u0060\u0060json\n", StringComparison.OrdinalIgnoreCase) &&
            answer.EndsWith("\u0060\u0060\u0060", StringComparison.Ordinal))
            answer = answer[8..^3].Trim();
        if (answer.Length > 16_000)
            throw new FormatException("Resposta estruturada muito longa.");
        using var json = JsonDocument.Parse(answer, new() { MaxDepth = 5 });
        var root = json.RootElement;
        if (root.ValueKind != JsonValueKind.Object)
            throw new FormatException("O modelo deve responder com um objeto JSON.");
        var members = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var property in root.EnumerateObject())
        {
            if (property.Name is not ("answer" or "tool" or "args" or "plan") || !members.TryAdd(property.Name, property.Value))
                throw new FormatException("Campo inválido ou duplicado.");
        }
        var plan = members.TryGetValue("plan", out var proposed) ? Text(proposed, 1000) : null;
        if (members.TryGetValue("answer", out var final) && !members.ContainsKey("tool") && !members.ContainsKey("args"))
            return new(Text(final, 6000), null, plan);
        if (!members.TryGetValue("tool", out var name) || !members.TryGetValue("args", out var args) ||
            members.ContainsKey("answer") || args.ValueKind != JsonValueKind.Object)
            throw new FormatException("Envie uma chamada ou uma resposta final.");
        var tool = Text(name, 32);
        var spec = Find(tool);
        var arguments = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var arg in args.EnumerateObject())
        {
            if (!spec.Required.Contains(arg.Name, StringComparer.Ordinal) || !arguments.TryAdd(arg.Name, Text(arg.Value, 8000)))
                throw new FormatException("Argumento desconhecido ou duplicado.");
        }
        if (arguments.Count != spec.Required.Length)
            throw new FormatException("Faltam argumentos obrigatórios.");
        return new(null, new(tool, arguments), plan);
    }

    private static string Text(JsonElement value, int limit) =>
        value.ValueKind == JsonValueKind.String && value.GetString() is { } result &&
        result.Length <= limit && !result.Contains('\0') ? result :
        throw new FormatException("Informe os argumentos como strings dentro do limite.");

    public static ToolSpec Find(string name) => Specs.SingleOrDefault(t => t.Name == name)
        ?? throw new FormatException("Ferramenta desconhecida.");

    public static bool IsAllowed(Permission permission, Risk risk) => risk is Risk.Read or Risk.Git or Risk.Network || permission != Permission.ReadOnly;
    public static bool NeedsApproval(Permission permission, Risk risk) => risk is Risk.Shell or Risk.Git or Risk.Network ||
        risk == Risk.Write && permission == Permission.Assisted;

    public async Task<ToolResult> InvokeAsync(ToolCall call, Permission permission,
        Func<Approval, Task<bool>> approve, CancellationToken ct, Action<Activity>? started = null)
    {
        var tool = Find(call.Tool);
        if (call.Args.Count != tool.Required.Length || tool.Required.Any(name => !call.Args.ContainsKey(name)))
            throw new FormatException("Argumentos incompatíveis com a ferramenta.");
        if (!IsAllowed(permission, tool.Risk) || tool.Name == "git_create_branch" && permission != Permission.Advanced)
            return new("Acesso bloqueado pelo perfil de permissões.", false);
        var args = call.Args;
        var target = args.GetValueOrDefault("path") ?? args.GetValueOrDefault("command") ?? "";
        if (tool.Risk == Risk.Write)
            workspace.Resolve(target, tool.Name is "create" or "mkdir");
        if (tool.Risk == Risk.Network)
            WebResearch.SearchUri(args["query"], english);
        if (tool.Risk == Risk.Shell)
            ProcessRunner.Shell(workspace.Root, args["command"], distribution);
        if (NeedsApproval(permission, tool.Risk) && !await approve(new(tool.Name,
            tool.Name switch
            {
                "create" => target + "\n\n" + args["text"],
                "edit" => target + "\n\nAntes\n" + args["old"] + "\n\nDepois\n" + args["new"],
                "git" => "git " + args["view"],
                "web_search" => $"Wikipédia ({(english ? "en" : "pt")})\n\n{args["query"]}",
                "git_create_branch" => "git branch -- " + GitBranchName(args["name"]),
                _ => target
            }, tool.Risk)))
            return new("Ação recusada pelo usuário.", false);
        ct.ThrowIfCancellationRequested();
        var operation = tool.Name switch
        {
            "list" or "read" or "search" => english ? "Analyzing project" : "Analisando o projeto",
            "create" or "edit" or "mkdir" => english ? "Modifying project files" : "Modificando arquivos",
            "git" or "git_create_branch" => english ? "Running Git" : "Executando Git",
            "web_search" => english ? "Searching Wikipedia" : "Pesquisando na Wikipédia",
            "verify" => (english ? "Running tests · " : "Executando testes · ") + (distribution ?? "PowerShell"),
            _ => (english ? "Running · " : "Executando no ") + (distribution ?? "PowerShell"),
        };
        started?.Invoke(new(tool.Risk == Risk.Network ? Stage.Online : tool.Name == "verify" ? Stage.Verifying : Stage.Executing,
            operation));

        switch (call.Tool)
        {
            case "list":
                return new(string.Join('\n', workspace.List(limit: 300)));
            case "read":
                var file = workspace.Read(args["path"]);
                return new(JsonSerializer.Serialize(new { file.Path, file.Hash, text = Fit(file.Text, 9_000) }));
            case "search":
                return new(Search(args["text"], ct));
            case "web_search":
                var articles = await WebResearch.SearchAsync(args["query"], english, ct);
                return new(JsonSerializer.Serialize(articles));
            case "create":
            case "edit":
                var change = call.Tool == "create"
                    ? await workspace.SaveAsync(target, null, args["text"], ct)
                    : await workspace.EditAsync(target, args["hash"], args["old"], args["new"], ct);
                return new($"Arquivo {change.Path} salvo. SHA-256 {change.AfterHash}", Change: change);
            case "mkdir":
                workspace.CreateDirectory(target);
                return new($"Diretório {target} criado.");
            case "git":
                var git = await GitAsync(args["view"], ct);
                return new(Fit(git.Stdout + git.Stderr, 6_000), git.ExitCode == 0);
            case "git_create_branch":
                var branch = await RunGitAsync(["branch", "--", GitBranchName(args["name"])], ct);
                return new(branch.ExitCode == 0 ? "Branch local criada." : Fit(branch.Stderr, 3000), branch.ExitCode == 0);
            case "shell":
            case "verify":
                return await ShellAsync(args["command"], ct);
            default:
                throw new InvalidOperationException("Ferramenta sem implementação.");
        }
    }

    private string Search(string text, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(text) || text.Length > 160)
            throw new ArgumentException("A busca precisa ter de 1 a 160 caracteres.");
        var hits = new StringBuilder();
        foreach (var path in workspace.List(limit: 600))
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                using var lines = new StringReader(workspace.Read(path).Text);
                var number = 0;
                while (lines.ReadLine() is { } line)
                {
                    number++;
                    if (line.Contains(text, StringComparison.OrdinalIgnoreCase))
                        hits.AppendLine($"{path}:{number} {Fit(line.Trim(), 240)}");
                    if (hits.Length >= 4800)
                        return Fit(hits.ToString(), 4800);
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or DecoderFallbackException) { }
        }
        return hits.Length == 0 ? "Nenhuma ocorrência encontrada na amostra." : hits.ToString();
    }

    public Task<ProcessResult> GitAsync(string view, CancellationToken ct)
    {
        string[] args = view switch
        {
            "status" => ["status", "--short", "--untracked-files=normal", "--ignore-submodules=all"],
            "diff" => ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--ignore-submodules=all", "HEAD", "--"],
            "log" => ["log", "-12", "--format=%h %s", "--no-decorate", "--no-notes"],
            "branches" => ["branch", "--no-color", "--no-column", "--list"],
            _ => throw new ArgumentException("Git aceita status, diff, log ou branches.")
        };
        return RunGitAsync(args, ct);
    }

    public static string GitBranchName(string name)
    {
        if (!System.Text.RegularExpressions.Regex.IsMatch(name,
            @"^[a-zA-Z0-9][a-zA-Z0-9_/-]{0,63}$", System.Text.RegularExpressions.RegexOptions.CultureInvariant,
            TimeSpan.FromMilliseconds(100)) || name.EndsWith('/') || name.Contains("//", StringComparison.Ordinal))
            throw new ArgumentException("Use um nome simples de branch, por exemplo feat/windows.");
        return name;
    }

    private Task<ProcessResult> RunGitAsync(string[] args, CancellationToken ct)
    {
        if (gitPath is null)
            throw new IOException("Selecione o git.exe confiável em Configurações.");
        if (!Directory.Exists(Path.Combine(workspace.Root, ".git")) && !File.Exists(Path.Combine(workspace.Root, ".git")))
            throw new IOException("Selecione a raiz de um repositório Git.");
        return ProcessRunner.RunAsync(new(gitPath, ["--no-pager", "--no-optional-locks",
            "-c", "core.fsmonitor=false", "-c", "core.hooksPath=NUL", "-c", "core.preloadIndex=false",
            "-c", "core.quotePath=false", ..args], workspace.Root, Environment: new Dictionary<string, string>
            {
                ["GIT_CONFIG_NOSYSTEM"] = "1", ["GIT_CONFIG_GLOBAL"] = "NUL", ["GIT_TERMINAL_PROMPT"] = "0"
            }), null, TimeSpan.FromSeconds(20), ct);
    }

    public async Task<ToolResult> ShellAsync(string command, CancellationToken ct)
    {
        terminal?.Invoke($"\n[{distribution ?? "PowerShell"}] {command}\n");
        var result = await ProcessRunner.RunAsync(ProcessRunner.Shell(workspace.Root, command, distribution), terminal,
            TimeSpan.FromMinutes(2), ct);
        terminal?.Invoke($"\nProcesso terminou com código {result.ExitCode}{(result.Truncated ? " · saída limitada" : "")}.\n");
        return new($"Código de saída {result.ExitCode}\n{Fit(result.Stdout + "\n" + result.Stderr, 6_000)}",
            result.ExitCode == 0);
    }

    public static string Fit(string value, int length) => value.Length <= length ? value : value[..length] + "\n[truncado]";
}
