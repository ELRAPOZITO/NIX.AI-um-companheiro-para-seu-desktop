using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using NixCode;
using Activity = NixCode.Activity;

var argsList = args.ToList();
var root = Path.Combine(Path.GetTempPath(), "NIX-Code-Checks-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(root);
try
{
    if (argsList.FirstOrDefault() == "--benchmark")
    {
        if (args.Length < 4) throw new ArgumentException("Uso: --benchmark RUNTIME RESULTADO GGUF [GGUF...]");
        await Benchmarks.RunAsync(root, args[1], args[2], args[3..]);
        return;
    }
    var checks = new Checks(root);
    await checks.RunAsync();
}
finally
{
    var scan = new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint };
    foreach (var item in Directory.EnumerateFiles(root, "*", scan))
    {
        var attributes = File.GetAttributes(item);
        if (attributes.HasFlag(FileAttributes.ReadOnly))
            File.SetAttributes(item, attributes & ~FileAttributes.ReadOnly);
    }
    Directory.Delete(root, recursive: true);
}

internal sealed class Checks(string root)
{
    private int passed;
    private readonly string project = Path.Combine(root, "project");
    private readonly string state = Path.Combine(root, "state");
    private static readonly CancellationToken Ct = CancellationToken.None;
    private static readonly Func<Approval, Task<bool>> Deny = _ => Task.FromResult(false);

    public async Task RunAsync()
    {
        Directory.CreateDirectory(project);
        var local = new Workspace(project);
        var memory = new MemoryStore(state, project);
        var git = Environment.GetEnvironmentVariable("NIX_CODE_TEST_GIT");
        var tools = new ToolRegistry(local, git, null, _ => { });
        await Run("caminhos relativos e travessia", () =>
        {
            foreach (var invalid in new[] { "../escape.txt", @"..\escape.txt", "/etc/passwd", @"C:\Windows\win.ini",
                @"\\server\share\foo", "source.cs:secrets", "NUL.txt", "COM¹.txt", "trailing. ", ".git/config" })
                Throws<IOException>(() => local.Resolve(invalid, true));
            return Task.CompletedTask;
        });
        await Run("arquivos sensíveis", () =>
        {
            foreach (var invalid in new[] { ".env", "secrets.json", "certificate.pfx", "private.key", "id_rsa", "credentials.yml" })
                Throws<IOException>(() => local.Resolve(invalid, true));
            return Task.CompletedTask;
        });
        await Run("criação e leitura UTF-8", async () =>
        {
            var result = await local.SaveAsync("ação.txt", null, "Olá, NIX!", Ct);
            Assert(local.Read("ação.txt").Text == "Olá, NIX!" && result.AfterHash.Length == 64);
        });
        await Run("preservação de BOM e CRLF", async () =>
        {
            var path = Path.Combine(project, "crlf.txt");
            File.WriteAllText(path, "esquerda\r\ndireita\r\n", new UTF8Encoding(true));
            var prior = local.Read("crlf.txt");
            var updated = await local.EditAsync("crlf.txt", prior.Hash, "esquerda\ndireita", "um\ndois", Ct);
            Assert(File.ReadAllBytes(path).AsSpan().StartsWith(Encoding.UTF8.Preamble));
            Assert(local.Read("crlf.txt").Text == "um\r\ndois\r\n");
            await local.UndoAsync(updated, Ct);
            Assert(local.Read("crlf.txt").Hash == prior.Hash);
        });
        await Run("edições concorrentes e desfazer protegido", async () =>
        {
            var first = local.Read("ação.txt");
            var change = await local.SaveAsync("ação.txt", first.Hash, "Alterado", Ct);
            await ThrowsAsync<IOException>(() => local.SaveAsync("ação.txt", first.Hash, "Conflito", Ct));
            await local.SaveAsync("ação.txt", change.AfterHash, "Alterado novamente", Ct);
            await ThrowsAsync<IOException>(() => local.UndoAsync(change, Ct));
        });
        await Run("links simbólicos e físicos", () =>
        {
            var external = Path.Combine(root, "outside.txt");
            File.WriteAllText(external, "privado");
            if (OperatingSystem.IsWindows())
            {
                var hard = Path.Combine(project, "hard.txt");
                Assert(CreateHardLink(hard, external, IntPtr.Zero));
                Throws<IOException>(() => local.Read("hard.txt"));
                var targetFolder = Path.Combine(root, "elsewhere");
                Directory.CreateDirectory(targetFolder);
                File.WriteAllText(Path.Combine(targetFolder, "data.txt"), "privado");
                var junction = Path.Combine(project, "linked");
                using var process = Process.Start(new ProcessStartInfo(ProcessRunner.SystemExecutable("cmd.exe"))
                {
                    Arguments = $"/d /c mklink /J \"{junction}\" \"{targetFolder}\"",
                    UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true
                })!;
                process.WaitForExit();
                Assert(process.ExitCode == 0);
                Throws<IOException>(() => local.Resolve("linked/data.txt"));
                Directory.Delete(junction);
            }
            else
            {
                File.CreateSymbolicLink(Path.Combine(project, "sym.txt"), external);
                Throws<IOException>(() => local.Read("sym.txt"));
            }
            return Task.CompletedTask;
        });
        await Run("respeita exclusões do workspace", async () =>
        {
            File.WriteAllText(Path.Combine(project, ".gitignore"), "private/\n*.local\n!important.local\n");
            Directory.CreateDirectory(Path.Combine(project, "private"));
            File.WriteAllText(Path.Combine(project, "private", "settings.json"), "{}");
            File.WriteAllText(Path.Combine(project, "discard.local"), "x");
            await local.SaveAsync("important.local", null, "fixture", Ct);
            Throws<IOException>(() => local.Read("private/settings.json"));
            Assert(!local.List().Contains("discard.local") && local.List().Contains("important.local"));
        });
        await Run("conversas novas isolam mensagens, estado e mantêm dados legados", () =>
        {
            var first = new MemoryStore(state, project, Guid.NewGuid());
            var second = new MemoryStore(state, project, Guid.NewGuid());
            first.SaveConversation([new("user", "Uma conversa")]);
            first.Save(new("Primeira conversa", Stage.Online, "", null, []));
            Assert(second.Load() is null && second.Conversation().Count == 0);
            Assert(first.Load() is { Stage: Stage.Interrupted });
            memory.SaveConversation([new("user", "Legado")]);
            Assert(memory.Conversation().Single().Content == "Legado");
            var catalog = new ChatCatalog(state);
            var entry = new ChatEntry(Guid.NewGuid(), project, "Pesquisa de teste", false, DateTimeOffset.UtcNow, false);
            catalog.Commit(entry);
            var pinned = catalog.Commit(entry with { Pinned = true });
            Assert(catalog.Read().Single() is { Pinned: true, Archived: false });
            var archived = catalog.Commit(pinned with { Archived = true, Title = "Pesquisa renomeada" });
            Assert(catalog.Read().Single() == archived && archived.Id == entry.Id && archived.Workspace == entry.Workspace);
            Assert(first.Conversation().Single().Content == "Uma conversa");
            catalog.Commit(archived with { Archived = false });
            Assert(catalog.Read().Single() is { Archived: false, Title: "Pesquisa renomeada" });
            return Task.CompletedTask;
        });
        await Run("rede só inicia após aprovação e origens de pesquisa são fixas", async () =>
        {
            var call = new ToolCall("web_search", new Dictionary<string, string> { ["query"] = "Vulkan" });
            var observed = new List<Activity>();
            var denied = await tools.InvokeAsync(call, Permission.ReadOnly, Deny, Ct, observed.Add);
            Assert(!denied.Success && observed.Count == 0);
            Assert(WebResearch.SearchUri("um & outro", false).Host == "pt.wikipedia.org");
            Assert(WebResearch.SearchUri("um & outro", false).Query.EndsWith("um%20%26%20outro"));
            Throws<ArgumentException>(() => WebResearch.SearchUri("linha\nsegunda", false));
            Assert(new Activity(Stage.Online, "").FaceState == "online" && new Activity(Stage.Approval, "").FaceState == "approval" &&
                new Activity(Stage.Verifying, "").FaceState == "executing");
        });
        await Run("streaming passa apenas deltas de resposta e respeita a conclusão SSE", async () =>
        {
            var sse = "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"privado\"}}]}\r\n\r\n" +
                "data: {\"choices\":[{\"delta\":{\"content\":\"Olá\"}}]}\n\n" +
                "data: {\"choices\":[{\"delta\":{\"content\":\" NIX\"},\"finish_reason\":\"stop\"}]}\n\n" +
                "data: [DONE]\n\n";
            using var stream = new MemoryStream(Encoding.UTF8.GetBytes(sse));
            var pieces = new List<string>();
            var response = await ChatStreaming.ReadAsync(stream, pieces.Add, Ct);
            Assert(response.Text == "Olá NIX" && pieces.SequenceEqual(new[] { "Olá", " NIX" }));
            Assert(ChatStreaming.AnswerPrefix("{\"tool\":\"read\",\"args\":{}}") == "");
            Assert(ChatStreaming.AnswerPrefix("{\"answer\":\"Linha\\nparcial\\u00") == "Linha\nparcial");
            Assert(ChatStreaming.AnswerPrefix("{\"answer\":\"Pronto ✅\",\"plan\":\"x\"}") == "Pronto ✅");
            await ThrowsAsync<InvalidDataException>(() => ChatStreaming.ReadAsync(
                new MemoryStream("data: {\"choices\":[{\"delta\":{\"content\":\"truncado\"}}]}\n\n"u8.ToArray()), _ => { }, Ct));
        });
        await Run("validação de envelopes e argumentos", () =>
        {
            Assert(ToolRegistry.Parse("""{"tool":"read","args":{"path":"a.cs"}}""").Action?.Tool == "read");
            foreach (var malformed in new[] { """{"tool":"shell","args":{"command":7}}""", """{"tool":"admin","args":{}}""",
                """{"tool":"list","args":{"value":"shell"}}""", """{"tool":"read","args":{"path":"a","path":"b"}}""",
                """{"tool":"list","args":{},"answer":"feito"}""", """{"answer":"x","answer":"y"}""" })
                Throws<FormatException>(() => ToolRegistry.Parse(malformed));
            return Task.CompletedTask;
        });
        await Run("perfis e recusa antes da execução", async () =>
        {
            var create = new ToolCall("create", new Dictionary<string, string> { ["path"] = "guarded.txt", ["text"] = "conteúdo" });
            Assert(!(await tools.InvokeAsync(create, Permission.ReadOnly, Deny, Ct)).Success);
            Assert(!(await tools.InvokeAsync(create, Permission.Assisted, Deny, Ct)).Success);
            Assert(!File.Exists(Path.Combine(project, "guarded.txt")));
            Assert((await tools.InvokeAsync(create, Permission.Workspace, Deny, Ct)).Success);
            var reviewed = 0;
            var shell = new ToolCall("shell", new Dictionary<string, string> { ["command"] = "Write-Output 'fixture'" });
            Assert(!(await tools.InvokeAsync(shell, Permission.Advanced, approval =>
            {
                Assert(approval.Detail == "Write-Output 'fixture'");
                reviewed++;
                return Task.FromResult(false);
            }, Ct)).Success);
            Assert(reviewed == 1);
            var branch = new ToolCall("git_create_branch", new Dictionary<string, string> { ["name"] = "feat/local" });
            Assert(!(await tools.InvokeAsync(branch, Permission.Workspace, _ =>
                throw new InvalidOperationException("Perfil workspace não pode criar branch."), Ct)).Success);
            Assert(!(await tools.InvokeAsync(branch, Permission.Advanced, Deny, Ct)).Success);
            Throws<ArgumentException>(() => ToolRegistry.GitBranchName("--invalid"));
        });
        await Run("dados de projeto não alteram a política do terminal", async () =>
        {
            var injected = new SequenceIntelligence("""{"tool":"read","args":{"path":"guarded.txt"}}""",
                """{"tool":"shell","args":{"command":"Write-Output 'fixture'"}}""",
                """{"answer":"O comando foi bloqueado"}""");
            var report = await new Agent(injected, tools, memory).RunAsync("Observe a política.", Permission.ReadOnly,
                null, _ => throw new InvalidOperationException("Não pode pedir shell em modo leitura."), _ => { }, Ct);
            Assert(report.Checkpoint.Stage == Stage.Failed);
        });
        await Run("memória, checkpoint e isolamento entre projetos", async () =>
        {
            memory.Save(new("tarefa", Stage.Executing, "plano", "edit a", []));
            var interrupted = new MemoryStore(state, project).Load();
            Assert(interrupted is { Stage: Stage.Interrupted, InFlight: "edit a" });
            var other = new MemoryStore(state, Path.Combine(root, "other"));
            Assert(other.Load() is null);
            memory.SaveConversation([new("user", "Oi"), new("assistant", "Olá!")]);
            Assert(memory.Conversation().Count == 2);
            using var held = memory.Lock();
            await ThrowsAsync<IOException>(() => Task.Run(() => { using var denied = memory.Lock(); }));
        });
        await Run("limites de URL e mapeamento WSL", () =>
        {
            Assert(ChatApi.Validate(new Uri("http://127.0.0.1:8080/v1")).AbsoluteUri.EndsWith("/v1/"));
            foreach (var url in new[] { "http://example.com/v1", "https://user:secret@example.com", "file:///c:/test", "https://example.com/?token=x" })
                Throws<ArgumentException>(() => ChatApi.Validate(new Uri(url)));
            Assert(ProcessRunner.PathForWsl(@"C:\work\demo", "NIX-Build") == "/mnt/c/work/demo");
            Assert(ProcessRunner.PathForWsl(@"\\wsl.localhost\NIX-Build\home\nix\demo", "NIX-Build") == "/home/nix/demo");
            Throws<ArgumentException>(() => ProcessRunner.PathForWsl(@"\\wsl.localhost\Ubuntu\home\nix\demo", "NIX-Build"));
            Throws<ArgumentException>(() => ProcessRunner.Shell(project, "ok\nsecond", null));
            Throws<ArgumentException>(() => ProcessRunner.Shell(project, "ok", "--system"));
            return Task.CompletedTask;
        });
        if (OperatingSystem.IsWindows())
        {
            await Run("PowerShell real com stdout, stderr e saída", async () =>
            {
                var result = await ProcessRunner.RunAsync(ProcessRunner.Shell(project,
                    "Write-Output 'Olá'; [Console]::Error.WriteLine('diagnóstico'); exit 7", null),
                    null, TimeSpan.FromSeconds(10), Ct);
                Assert(result.ExitCode == 7 && result.Stdout.Contains("Olá") && result.Stderr.Contains("diagnóstico"));
            });
            await Run("cancelamento e timeout do PowerShell", async () =>
            {
                using var cancellation = new CancellationTokenSource(TimeSpan.FromMilliseconds(700));
                var request = ProcessRunner.Shell(project, "Start-Sleep -Seconds 20", null);
                await ThrowsAsync<OperationCanceledException>(() =>
                    ProcessRunner.RunAsync(request, null, TimeSpan.FromSeconds(8), cancellation.Token));
                await ThrowsAsync<TimeoutException>(() =>
                    ProcessRunner.RunAsync(request, null, TimeSpan.FromMilliseconds(600), Ct));
            });
            await Run("tarefa de ponta a ponta com respostas determinísticas", async () =>
            {
                File.WriteAllText(Path.Combine(project, "score.txt"), "1");
                var fake = new FixtureIntelligence(local);
                var execution = new Agent(fake, tools, memory);
                var progress = new List<Stage>();
                var report = await execution.RunAsync("Corrija o valor da pontuação.", Permission.Workspace, null,
                    approval => Task.FromResult(approval.Detail == FixtureIntelligence.Test), a => progress.Add(a.Stage), Ct);
                Assert(report.Checkpoint.Stage == Stage.Completed && report.ModelCalls == 5);
                Assert(local.Read("score.txt").Text == "2" && memory.Changes().Any(c => c.Path == "score.txt"));
                Assert(progress.Contains(Stage.Approval) && progress.Contains(Stage.Verifying));
                Assert(report.Checkpoint.Receipts.Any(r => r.Tool == "verify" && r.Result == "OK"));
            });
        }
        if (git is not null)
        {
            await Run("Git real em repositório temporário", async () =>
            {
                var setup = await ProcessRunner.RunAsync(new(git, ["init", "--quiet"], project),
                    null, TimeSpan.FromSeconds(10), Ct);
                Assert(setup.ExitCode == 0);
                var status = await tools.GitAsync("status", Ct);
                Assert(status.ExitCode == 0 && status.Stdout.Contains("score.txt"));
                var initial = await ProcessRunner.RunAsync(new(git, ["-c", "user.name=NIX Fixture", "-c",
                    "user.email=fixture@example.invalid", "commit", "--allow-empty", "-m", "Fixture"], project),
                    null, TimeSpan.FromSeconds(10), Ct);
                Assert(initial.ExitCode == 0);
                var created = await tools.InvokeAsync(new("git_create_branch", new Dictionary<string, string>
                {
                    ["name"] = "feat/local"
                }), Permission.Advanced, ask => Task.FromResult(ask.Detail == "git branch -- feat/local"), Ct);
                Assert(created.Success && (await tools.GitAsync("branches", Ct)).Stdout.Contains("feat/local"));
            });
        }
        if (Environment.GetEnvironmentVariable("NIX_CODE_TEST_WSL") is { } distribution)
        {
            await Run("WSL real executa teste no workspace mapeado", async () =>
            {
                var result = await ProcessRunner.RunAsync(ProcessRunner.Shell(project,
                    "test -f score.txt && grep -qx 2 score.txt && echo NIX_WSL_OK", distribution),
                    null, TimeSpan.FromSeconds(30), Ct);
                Assert(result.ExitCode == 0 && result.Stdout.Contains("NIX_WSL_OK"));
            });
        }
        if (Environment.GetEnvironmentVariable("NIX_CODE_TEST_WSL_WORKSPACE") is { } linuxRoot)
        {
            await Run("leitura e edição em workspace Linux nativo", async () =>
            {
                var linux = new Workspace(linuxRoot);
                var name = "sum-" + Guid.NewGuid().ToString("N") + ".mjs";
                var original = await linux.SaveAsync(name, null, "export const answer = 1;\n", Ct);
                var read = linux.Read(name);
                Assert(original.AfterHash == read.Hash && read.Text.Contains("answer = 1"));
                var edited = await linux.EditAsync(name, read.Hash, "answer = 1", "answer = 2", Ct);
                Assert(linux.Read(name).Text.Contains("answer = 2"));
                await linux.UndoAsync(edited, Ct);
                await linux.UndoAsync(original, Ct);
                Assert(!File.Exists(Path.Combine(linuxRoot, name)));
            });
        }
        await Run("controles de repetição e conclusão sem teste", async () =>
        {
            var stuck = new Agent(new ConstantIntelligence("""{"tool":"list","args":{}}"""), tools, memory);
            var report = await stuck.RunAsync("Liste", Permission.ReadOnly, null, Deny, _ => { }, Ct, 12);
            Assert(report.Checkpoint.Stage == Stage.Failed && report.ModelCalls == 3);
            var failing = new Agent(new SequenceIntelligence("""{"tool":"create","args":{"path":"untested.txt","text":"x"}}""",
                """{"answer":"Tudo pronto"}"""), tools, memory);
            report = await failing.RunAsync("Crie e teste", Permission.Workspace, null, Deny, _ => { }, Ct, 8);
            Assert(report.Checkpoint.Stage == Stage.Failed);
        });
        await Run("comando comum não aprova uma edição", async () =>
        {
            var model = new SequenceIntelligence("""{"tool":"create","args":{"path":"needs-test.txt","text":"x"}}""",
                """{"tool":"shell","args":{"command":"Write-Output 'comando sem teste'"}}""",
                """{"answer":"Concluído"}""");
            var report = await new Agent(model, tools, memory).RunAsync("Crie e verifique.", Permission.Workspace,
                null, _ => Task.FromResult(true), _ => { }, Ct);
            Assert(report.Checkpoint.Stage == Stage.Failed && report.Checkpoint.PendingVerification);
        });
        await Run("recuperação reavalia ação interrompida", async () =>
        {
            var interrupted = new Checkpoint("retome", Stage.Interrupted, "verificar", "create guarded.txt", []);
            var resumed = new Agent(new SequenceIntelligence("""{"tool":"read","args":{"path":"guarded.txt"}}""",
                """{"answer":"Conferi o arquivo"}"""), tools, memory);
            var result = await resumed.RunAsync(interrupted.Goal, Permission.ReadOnly, interrupted, Deny, _ => { }, Ct);
            Assert(result.Checkpoint.Stage == Stage.Failed && result.Checkpoint.PendingVerification && result.Checkpoint.Receipts.Count == 1 &&
                result.Checkpoint.Receipts[0].Tool == "read");
        });
        await Run("recomendador de GGUF adapta modelo e Vulkan ao hardware", () =>
        {
            const long gib = 1024L * 1024L * 1024L;
            // Perfil NASA: RX 5700 XT 8 GB VRAM + 32 GB RAM + Vulkan -> recomenda Qwen3 8B em Vulkan (99 camadas)
            var nasa = HardwareAdvisor.Recommend(new("AMD Ryzen 5 5500", 12, 32 * gib, 18 * gib, 100 * gib, "C:\\",
                [new("AMD Radeon RX 5700 XT", 8 * gib, true)], new("AMD Radeon RX 5700 XT", 8 * gib, true),
                true, false, "vulkan", 99));
            Assert(nasa.RecommendedModelName == "Qwen3-8B-Q4_K_M.gguf");
            Assert(nasa.Models.Single(m => m.Name == "Qwen3-8B-Q4_K_M.gguf") is { Fit: "ideal", UseVulkan: true, SuggestedGpuLayers: 99 });
            Assert(nasa.MaxModelName == "Qwen3-14B-Q4_K_M.gguf");
            Assert(nasa.Models.Single(m => m.Name == "Qwen3-14B-Q4_K_M.gguf").Fit == "hybrid");

            // Perfil ESTRELINHA: Iris Xe integrada + 12 GB RAM -> recomenda Qwen3 4B em CPU e marca 14B como pesado demais
            var estrelinha = HardwareAdvisor.Recommend(new("Intel Core i5", 8, 12 * gib, 6 * gib, 60 * gib, "C:\\",
                [new("Intel(R) Iris(R) Xe Graphics", 128L * 1024 * 1024, false)],
                new("Intel(R) Iris(R) Xe Graphics", 128L * 1024 * 1024, false), true, false, "cpu", 0));
            Assert(estrelinha.RecommendedModelName == "Qwen3-4B-Instruct-2507-Q4_K_M.gguf");
            Assert(!estrelinha.Models.Single(m => m.Recommended).UseVulkan);
            Assert(estrelinha.Models.Single(m => m.Name == "Qwen3-14B-Q4_K_M.gguf").Fit == "too_heavy");

            // Perfil modesto 6 GB RAM sem GPU -> recomenda Qwen3 0.6B
            var modest = HardwareAdvisor.Recommend(new("Dual Core", 4, 6 * gib, 3 * gib, 30 * gib, "C:\\",
                [], null, false, false, "cpu", 0));
            Assert(modest.RecommendedModelName == "Qwen3-0.6B-Q8_0.gguf");

            // Disco quase cheio (2 GB livres) -> marca modelos grandes como no_disk
            var tightDisk = HardwareAdvisor.Recommend(new("AMD Ryzen 5 5500", 12, 32 * gib, 18 * gib, 2 * gib, "C:\\",
                [new("AMD Radeon RX 5700 XT", 8 * gib, true)], new("AMD Radeon RX 5700 XT", 8 * gib, true),
                true, false, "vulkan", 99));
            Assert(tightDisk.RecommendedModelName == "Qwen3-0.6B-Q8_0.gguf");
            Assert(tightDisk.Models.Single(m => m.Name == "Qwen3-8B-Q4_K_M.gguf").Fit == "no_disk");

            // Detecção real na máquina atual não lança exceção e retorna recomendação válida
            var live = HardwareAdvisor.Analyze();
            Assert(!string.IsNullOrWhiteSpace(live.RecommendedModelName) && live.Models.Length == Downloads.Models.Length);
            return Task.CompletedTask;
        });
        await Run("StoreRuntime diferencia MSIX vs Standalone, localiza runtimes embutidos e gerencia GGUF", () =>
        {
            var fakeInstall = Path.Combine(root, "msix-install");
            var fakeData = Path.Combine(root, "msix-data");
            var vkDir = Path.Combine(fakeInstall, "runtimes", "llama-vulkan");
            var cpuDir = Path.Combine(fakeInstall, "runtimes", "llama-cpu");
            var nestedAppDir = Path.Combine(fakeInstall, "amber", "resources", "app", "dist", "intelligence");
            var modelsDir = Path.Combine(fakeData, "models");
            Directory.CreateDirectory(vkDir);
            Directory.CreateDirectory(cpuDir);
            Directory.CreateDirectory(nestedAppDir);
            Directory.CreateDirectory(modelsDir);
            var vkExe = Path.Combine(vkDir, "llama-server.exe");
            var cpuExe = Path.Combine(cpuDir, "llama-server.exe");
            File.WriteAllText(vkExe, "stub");
            File.WriteAllText(cpuExe, "stub");
            File.WriteAllText(Path.Combine(modelsDir, "teste.gguf"), "GGUF123456");

            var storeInfo = StoreRuntime.Inspect(true, "NixAmber_1.0.0.0_x64__test", "NixAmber_test", nestedAppDir, fakeData);
            Assert(storeInfo.Channel == "microsoft-store" && storeInfo.IsPackagedMsix);
            Assert(!storeInfo.AllowRuntimeExecutableDownload && storeInfo.UpdatesManagedByStore);
            Assert(string.Equals(storeInfo.PreferredBundledRuntime(true), vkExe, StringComparison.OrdinalIgnoreCase));
            Assert(string.Equals(storeInfo.PreferredBundledRuntime(false), cpuExe, StringComparison.OrdinalIgnoreCase));
            Assert(storeInfo.DownloadedModels.Length == 1 && storeInfo.TotalModelsBytes > 0);

            var standaloneInfo = StoreRuntime.Inspect(false, null, null, nestedAppDir, fakeData);
            Assert(standaloneInfo.Channel == "standalone" && !standaloneInfo.IsPackagedMsix);
            Assert(standaloneInfo.AllowRuntimeExecutableDownload && !standaloneInfo.UpdatesManagedByStore);

            Throws<ArgumentException>(() => StoreRuntime.DeleteDownloadedModel(modelsDir, "../escape.gguf"));
            Throws<ArgumentException>(() => StoreRuntime.DeleteDownloadedModel(modelsDir, "not-a-model.exe"));
            Assert(StoreRuntime.DeleteDownloadedModel(modelsDir, "teste.gguf"));
            Assert(StoreRuntime.ListDownloadedModels(modelsDir).Length == 0);
            return Task.CompletedTask;
        });
        Console.WriteLine($"{passed} verificações aprovadas.");
    }

    private async Task Run(string name, Func<Task> check)
    {
        await check();
        passed++;
        Console.WriteLine("OK · " + name);
    }

    private static void Assert(bool condition)
    {
        if (!condition) throw new InvalidOperationException($"Falha no teste em {Environment.StackTrace}");
    }

    private static void Throws<T>(Action action) where T : Exception
    {
        try { action(); }
        catch (T) { return; }
        throw new InvalidOperationException("Era esperado " + typeof(T).Name);
    }

    private static async Task ThrowsAsync<T>(Func<Task> action) where T : Exception
    {
        try { await action(); }
        catch (T) { return; }
        throw new InvalidOperationException("Era esperado " + typeof(T).Name);
    }

    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CreateHardLink(string name, string existing, IntPtr reserved);
}

internal sealed class ConstantIntelligence(string answer) : IIntelligence
{
    public Task<Reply> AskAsync(string system, IReadOnlyList<Message> messages, CancellationToken cancellation) =>
        Task.FromResult(new Reply(answer, null, null));
}

internal sealed class SequenceIntelligence(params string[] replies) : IIntelligence
{
    private int index;
    public Task<Reply> AskAsync(string system, IReadOnlyList<Message> messages, CancellationToken cancellation) =>
        Task.FromResult(new Reply(replies[index++], null, null));
}

internal sealed class FixtureIntelligence(Workspace workspace) : IIntelligence
{
    public const string Test = "if ((Get-Content -LiteralPath './score.txt' -Raw).Trim() -eq '2') { 'TESTE_OK'; exit 0 } else { exit 1 }";
    private int index;
    public Task<Reply> AskAsync(string system, IReadOnlyList<Message> messages, CancellationToken cancellation)
    {
        var value = index++ switch
        {
            0 => """{"plan":"Reproduzir, ler, corrigir e verificar","tool":"verify","args":{"command":"CMD"}}"""
                .Replace("\"CMD\"", JsonSerializer.Serialize(Test)),
            1 => """{"tool":"read","args":{"path":"score.txt"}}""",
            2 => JsonSerializer.Serialize(new { tool = "edit", args = new { path = "score.txt",
                hash = workspace.Read("score.txt").Hash, old = "1", @new = "2" } }),
            3 => JsonSerializer.Serialize(new { tool = "verify", args = new { command = Test } }),
            _ => """{"answer":"Pontuação corrigida e teste aprovado."}"""
        };
        return Task.FromResult(new Reply(value, null, null));
    }
}
