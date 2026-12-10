#if DEBUG
namespace NixCode;

internal sealed partial class MainWindow
{
    // Exercita as integrações no build Debug. As operações e a consulta são fixas e usam um fixture.
    public void EnableVisualChecks(string evidenceFolder)
    {
        Shown += async (_, _) =>
        {
            Directory.CreateDirectory(evidenceFolder);
            try
            {
                using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(85));
                var ct = deadline.Token;
                await face.WaitUntilReadyForCheckAsync(ct);
                await face.CaptureForCheckAsync(Path.Combine(evidenceFolder, "rosto-repouso.png"));
                Require(await RunProbeAsync(null, "power", evidenceFolder, ct), "PowerShell");
                if (options.Wsl is { } distribution)
                    Require(await RunProbeAsync(distribution, "wsl", evidenceFolder, ct), "WSL");

                var web = RunPublicSourceProbeAsync(ct);
                var blue = await CaptureDuringAsync(web, "rosto-online", evidenceFolder);
                var results = await web;
                Require(results.Count > 0 && blue, "Wikipédia e paleta azul");
                SetState(new(Stage.Completed, "Pesquisa real · " + results[0].Title));

                var runner = new ToolRegistry(workspace!, options.DetectGit(), null, AddTerminal, en);
                await WorkAsync(async cancellation =>
                {
                    var failed = await runner.InvokeAsync(new("shell", new Dictionary<string, string> { ["command"] = "exit 12" }),
                        Permission.Assisted, _ => Task.FromResult(true), cancellation, SetState);
                    Require(!failed.Success, "Erro real de processo");
                    SetState(new(Stage.Failed, "Código 12"));
                    var recovered = await runner.InvokeAsync(new("shell", new Dictionary<string, string>
                    {
                        ["command"] = "Write-Output 'NIX_RECUPERADO'"
                    }), Permission.Assisted, _ => Task.FromResult(true), cancellation, SetState);
                    Require(recovered.Success && recovered.Output.Contains("NIX_RECUPERADO"), "Recuperação real");
                    SetState(new(Stage.Completed, "Recuperação confirmada"));
                });
                var cancelled = false;
                await WorkAsync(async cancellation =>
                {
                    var action = runner.InvokeAsync(new("shell", new Dictionary<string, string>
                    {
                        ["command"] = "Start-Sleep -Seconds 10"
                    }), Permission.Assisted, _ => Task.FromResult(true), cancellation, SetState);
                    await Task.Delay(700, ct);
                    stop.PerformClick();
                    try { await action; }
                    catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { cancelled = true; throw; }
                });
                Require(cancelled, "Interrupção da execução");
                ClientSize = new Size(790, 610);
                await Task.Delay(160, ct);
                Require(composer.Bottom <= readingColumn.ClientSize.Height && faceHost.Height >= 168,
                    "Layout compacto");
                SetState(new(Stage.Idle, "Pronto"));
                File.WriteAllText(Path.Combine(evidenceFolder, "validation.txt"),
                    "PASS: WebView2, repouso, PowerShell, WSL (quando configurado), pesquisa pública azul, recuperação e cancelamento.\n");
            }
            catch (Exception ex)
            {
                File.WriteAllText(Path.Combine(evidenceFolder, "validation.txt"), "FAIL: " + ex);
                SetState(new(Stage.Failed, ex.Message));
            }
        };
    }

    private async Task<IReadOnlyList<WebResult>> RunPublicSourceProbeAsync(CancellationToken ct)
    {
        SetState(new(Stage.Online, "Consultando a Wikipédia em português e inglês"));
        var articles = await WebResearch.SearchAsync("Vulkan", false, ct);
        var secondEdition = await WebResearch.SearchAsync("Vulkan (API)", true, ct);
        var related = await WebResearch.SearchAsync("Khronos Group", true, ct);
        return [.. articles, .. secondEdition, .. related];
    }

    private async Task<bool> RunProbeAsync(string? distro, string name, string evidence, CancellationToken ct)
    {
        var command = distro is null ? "Start-Sleep -Milliseconds 1800; Write-Output 'NIX_COLOR_OK'" :
            "sleep 2 && printf 'NIX_COLOR_OK'";
        var registry = new ToolRegistry(workspace!, options.DetectGit(), distro, AddTerminal, en);
        var execution = registry.InvokeAsync(new("shell", new Dictionary<string, string> { ["command"] = command }),
            Permission.Assisted, _ =>
            {
                SetState(new(Stage.Approval, "Consulta de teste autorizada"));
                return Task.FromResult(true);
            }, ct, SetState);
        var green = await CaptureDuringAsync(execution, "rosto-execucao-" + name, evidence);
        var result = await execution;
        SetState(new(result.Success ? Stage.Completed : Stage.Failed, result.Output));
        return result.Success && result.Output.Contains("NIX_COLOR_OK") && green;
    }

    private async Task<bool> CaptureDuringAsync(Task action, string name, string directory)
    {
        var expectedGreen = !name.Contains("online", StringComparison.Ordinal);
        using var last = new MemoryStream();
        do
        {
            await Task.Delay(85);
            last.Position = 0;
            last.SetLength(0);
            await face.CaptureForCheckAsync(last);
            last.Position = 0;
            using var bitmap = new Bitmap(last);
            var nearest = 0;
            for (var y = bitmap.Height / 8; y < bitmap.Height * 3 / 5; y += 3)
            for (var x = bitmap.Width / 4; x < bitmap.Width * 3 / 4; x += 3)
            {
                var sample = bitmap.GetPixel(x, y);
                if (sample.G > 165 && (expectedGreen ? sample.G > sample.R + 13 && sample.G > sample.B + 11 :
                    sample.B > sample.R + 5 && sample.B > sample.G + 3))
                    nearest++;
            }
            if (nearest <= 14) continue;
            await File.WriteAllBytesAsync(Path.Combine(directory, name + ".png"), last.ToArray());
            return true;
        } while (!action.IsCompleted);
        return false;
    }

    private static void Require(bool condition, string step)
    {
        if (!condition) throw new InvalidOperationException("Verificação visual falhou: " + step);
    }
}
#endif
