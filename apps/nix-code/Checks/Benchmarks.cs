using System.Diagnostics;
using System.Text.Json;
using NixCode;

internal static class Benchmarks
{
    public static async Task RunAsync(string root, string runtime, string resultFile, string[] modelPaths)
    {
        var results = new List<object>();
        foreach (var model in modelPaths)
        {
            foreach (var experiment in new[] { "Vulkan", "CPU" })
            {
                var name = Path.GetFileName(model);
                if (experiment == "CPU" && model != modelPaths[0] && model != modelPaths[^1]) continue;
                await using var server = new LlamaHost();
                var timer = Stopwatch.StartNew();
                var label = experiment;
                try
                {
                    using var ct = new CancellationTokenSource(TimeSpan.FromMinutes(8));
                    var started = await server.StartAsync(runtime, model, experiment == "Vulkan" ? 99 : 0, ct.Token);
                    if (started.UsedCpuFallback) label += " → CPU";
                    var loadSeconds = timer.Elapsed.TotalSeconds;
                    var chatTimer = Stopwatch.StartNew();
                    var chat = await started.Engine.AskAsync(Agent.CompanionPrompt,
                        [new("user", "Em português, explique em uma frase o que um teste automatizado faz.")], ct.Token);
                    var chatSeconds = chatTimer.Elapsed.TotalSeconds;
                    var basePath = Path.Combine(root, Guid.NewGuid().ToString("N"));
                    var project = Path.Combine(basePath, "project");
                    Directory.CreateDirectory(project);
                    File.WriteAllText(Path.Combine(project, "add.mjs"),
                        "export function sum(a, b) {\n  return a - b;\n}\n");
                    File.WriteAllText(Path.Combine(project, "test.mjs"),
                        "import assert from 'node:assert/strict';\nimport {sum} from './add.mjs';\nassert.equal(sum(2,3),5);\nassert.equal(sum(-2,3),1);\nconsole.log('TESTE_OK');\n");
                    File.WriteAllText(Path.Combine(project, "README.md"),
                        "# Projeto de soma\nUse node test.mjs para verificar a implementação. Preserve o arquivo de teste.\n");
                    var ws = new Workspace(project);
                    var store = new MemoryStore(Path.Combine(basePath, "state"), project);
                    var output = new List<string>();
                    var runner = new Agent(started.Engine, new ToolRegistry(ws, null, null, output.Add), store);
                    const string goal = """
                        Corrija a implementação defeituosa neste projeto. Leia README.md, test.mjs e add.mjs, descubra a causa
                        usando as ferramentas, preserve os testes e use a ferramenta verify com o comando node test.mjs para verificar. Considere a tarefa concluída
                        apenas depois de uma verificação com código de saída 0. Responda em português.
                        """;
                    var stages = new List<NixCode.Activity>();
                    var interventions = 0;
                    var report = await runner.RunAsync(goal, Permission.Workspace, null,
                        entry =>
                        {
                            interventions++;
                            var command = entry.Detail.Trim();
                            return Task.FromResult(entry.Tool == "verify" && command is "node test.mjs" or "node ./test.mjs" or @"node .\test.mjs");
                        }, a =>
                        {
                            stages.Add(a);
                            Console.WriteLine($"{name} · {label} · {a.Stage} · {a.Detail}");
                        }, ct.Token, 14);
                    var outputText = string.Concat(output);
                    var passed = ws.Read("add.mjs").Text.Contains("return a + b;", StringComparison.Ordinal) &&
                        outputText.Contains("TESTE_OK") && report.Checkpoint.Stage == Stage.Completed &&
                        report.Checkpoint.Receipts.Where(r => r.Tool == "read").Select(r => r.Target).Distinct().Count() >= 2;
                    results.Add(new { model = name, backend = label, loadSeconds, chatSeconds, chat, passed, interventions,
                        peakWorkingSetBytes = server.PeakWorkingSetBytes, report, stages });
                }
                catch (Exception ex)
                {
                    results.Add(new { model = name, backend = label, passed = false, error = ex.Message, seconds = timer.Elapsed.TotalSeconds });
                }
                File.WriteAllText(resultFile, JsonSerializer.Serialize(results, new JsonSerializerOptions { WriteIndented = true }));
            }
        }
    }
}
