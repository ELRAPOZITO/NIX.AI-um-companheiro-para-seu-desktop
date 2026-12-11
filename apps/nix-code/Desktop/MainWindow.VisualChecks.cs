#if DEBUG
namespace NixCode;

internal sealed partial class MainWindow
{
    private Func<Approval, bool>? visualAuthorizer;
    private Action<Activity>? visualObserved;
    // Exercita as integrações no build Debug. As operações e a consulta são fixas e usam um fixture.
    public void EnableVisualChecks(string evidenceFolder)
    {
        Shown += async (_, _) =>
        {
            Directory.CreateDirectory(evidenceFolder);
            try
            {
                using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(150));
                var ct = deadline.Token;
                var workArea = Screen.FromControl(this).WorkingArea;
                ClientSize = new Size(Math.Min(Ui(1440), workArea.Width - Ui(12)),
                    Math.Min(Ui(848), workArea.Height - Ui(18)));
                Location = new Point(workArea.Left + (workArea.Width - Width) / 2,
                    workArea.Top + (workArea.Height - Height) / 2);
                await face.WaitUntilReadyForCheckAsync(ct);
                await face.CaptureForCheckAsync(Path.Combine(evidenceFolder, "rosto-repouso.png"));
                CaptureAmberWindow(evidenceFolder, "01-tela-inicial");
                await CheckRealConversationAsync(evidenceFolder, ct);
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
                WindowState = FormWindowState.Maximized;
                await Task.Delay(160, ct);
                Require(WindowState == FormWindowState.Maximized && faceHost.Width > 100, "Janela maximizada");
                WindowState = FormWindowState.Normal;
                foreach (var (width, height) in new[] { (430, 520), (550, 675) })
                {
                    ClientSize = new Size(Ui(width), Ui(height));
                    await Task.Delay(160, ct);
                    Require(composer.Bottom <= readingColumn.ClientSize.Height && faceHost.Height >= 168,
                        $"Layout compacto de {width} DIP");
                    Require(captionButtons.Length == 0 || titleCommands.Right <= captionButtons[0].Left,
                        $"Barra sem sobreposição em {width} DIP");
                    if (sendButton is not null)
                    {
                        var allowed = composer.RectangleToScreen(composer.ClientRectangle);
                        var sendBounds = sendButton.RectangleToScreen(sendButton.ClientRectangle);
                        var modelBounds = modelPicker.RectangleToScreen(modelPicker.ClientRectangle);
                        var permissionBounds = sessionPicker.RectangleToScreen(sessionPicker.ClientRectangle);
                        Require(allowed.Contains(sendBounds) && allowed.Contains(permissionBounds) &&
                            permissionBounds.Right <= modelBounds.Left, $"Compositor sem sobreposição em {width} DIP");
                    }
                }
                SetState(new(Stage.Idle, "Pronto"));
                if (Environment.GetEnvironmentVariable("NIX_CODE_DATA_HOME") is { Length: > 0 })
                {
                    EditSettings(SettingsSection.Models);
                    Require(settingsView is { Visible: true } && settingsView.Navigation.Visible && !readingColumn.Visible,
                        "Configurações integradas no layout compacto");
                    Require(settingsView!.CheckSearch(), "Pesquisa por categoria sem acentos");
                    GoHome();
                    Require(settingsView is null && readingColumn.Visible, "Retorno da navegação ao chat");
                    using var settingsProbe = new SettingsView(Settings.Load(), en, SettingsSection.Providers);
                    Require(settingsProbe.CheckSettingsPersistence(), "Rascunhos por perfil, persistência e credencial isolada");
                }
                var nativeBackdrop = micaBand;
                File.WriteAllText(Path.Combine(evidenceFolder, "validation.txt"),
                    "PASS: WebView2, repouso, PowerShell, WSL (quando configurado), pesquisa pública azul, recuperação, cancelamento, janela compacta (430 e 550 DIP) e uma conversa real com o agente.\n" +
                    "Com perfil isolado: configurações integradas, pesquisa, rascunhos por perfil, persistência e credencial de teste.\n" +
                    $"DPI: {DeviceDpi}. Faixa DWM aceita: {nativeBackdrop}. Tela: {Screen.FromControl(this).Bounds.Size}.\n");
            }
            catch (Exception ex)
            {
                File.WriteAllText(Path.Combine(evidenceFolder, "validation.txt"), "FAIL: " + ex);
                SetState(new(Stage.Failed, ex.Message));
            }
        };
    }

    private async Task CheckRealConversationAsync(string evidence, CancellationToken ct)
    {
        Require(workspace is not null && File.Exists(Path.Combine(workspace.Root, "test.mjs")), "Fixture de agente");
        var previousDistro = options.Wsl;
        options.Wsl = null;
        mode.SelectedIndex = 0;
        NewChat();
        var receipts = new List<Stage>();
        Stage current = Stage.Idle;
        var stageAt = Environment.TickCount64;
        visualObserved = update =>
        {
            if (current != update.Stage) stageAt = Environment.TickCount64;
            current = update.Stage;
            receipts.Add(current);
        };
        visualAuthorizer = request =>
            (request.Tool == "web_search" && request.Detail.EndsWith("Vulkan", StringComparison.OrdinalIgnoreCase)) ||
            (request.Tool == "verify" && (request.Detail == "node test.mjs" || request.Detail == "node ./test.mjs"));
        taskInput.Text = "Analise este projeto de exemplo. Use read com README.md. Depois chame web_search com a consulta pública exata Vulkan. Em seguida use verify para executar exatamente node test.mjs. Ao concluir, use um título Markdown, uma lista de fontes com link HTTPS e um bloco de código para o comando do teste. Responda em português. Não edite arquivos.";
        try
        {
            var run = StartAsync();
            var samples = new Dictionary<Stage, string>
            {
                [Stage.Planning] = "turno-pensando.png",
                [Stage.Online] = "turno-pesquisando.png",
                [Stage.Verifying] = "turno-executando.png"
            };
            using var frame = new MemoryStream();
            while (!run.IsCompleted)
            {
                await Task.Delay(95, ct);
                if (!samples.TryGetValue(current, out var name) ||
                    current == Stage.Planning && Environment.TickCount64 - stageAt < 430) continue;
                var selected = current;
                frame.Position = 0;
                frame.SetLength(0);
                await face.CaptureForCheckAsync(frame);
                if (selected != current || frame.Length == 0) continue;
                await File.WriteAllBytesAsync(Path.Combine(evidence, name), frame.ToArray(), ct);
                var shot = selected switch
                {
                    Stage.Planning => "03-thinking-mode",
                    Stage.Online => "04-online-awareness",
                    _ => "05-execution-awareness"
                };
                if (Environment.TickCount64 - stageAt > 580 && !File.Exists(Path.Combine(evidence, shot + ".png")))
                    CaptureAmberWindow(evidence, shot);
                if (selected == Stage.Planning && File.Exists(Path.Combine(evidence, shot + ".png"))) samples.Remove(selected);
            }
            await run;
            await Task.Delay(190, ct);
            CaptureAmberWindow(evidence, "02-conversa-ativa");
            var checkpoint = memory?.Load();
            File.WriteAllText(Path.Combine(evidence, "turno-real.txt"),
                "Etapas: " + string.Join(", ", receipts.Distinct()) + "\n" +
                string.Join("\n", checkpoint?.Receipts.Select(item => item.Tool + ": " + item.Result) ?? []) +
                "\nResposta:\n" + conversation.LastOrDefault()?.Content);
            Require(checkpoint?.Receipts.Any(row => row.Tool == "read" && row.Result == "OK") == true &&
                checkpoint.Receipts.Any(row => row.Tool == "web_search" && row.Result == "OK") &&
                checkpoint.Receipts.Any(row => row.Tool == "verify" && row.Result == "OK"), "Turno do agente com ferramentas reais");
            Require(conversation.LastOrDefault()?.Role == "assistant" && receipts.Contains(Stage.Replying) &&
                receipts.Contains(Stage.Online) && receipts.Contains(Stage.Verifying), "Resposta em streaming e estados reais");
        }
        finally
        {
            visualAuthorizer = null;
            visualObserved = null;
            options.Wsl = previousDistro;
        }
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
            var full = expectedGreen ? "05-execution-awareness" : "04-online-awareness";
            if (!File.Exists(Path.Combine(directory, full + ".png")))
                CaptureAmberWindow(directory, full);
            return true;
        } while (!action.IsCompleted);
        return false;
    }

    private void CaptureAmberWindow(string directory, string name)
    {
        if (Form.ActiveForm != this || WindowState == FormWindowState.Minimized) return;
        var bounds = RectangleToScreen(ClientRectangle);
        if (!Screen.FromControl(this).Bounds.Contains(bounds)) return;
        using var image = new Bitmap(bounds.Width, bounds.Height);
        using var graphics = Graphics.FromImage(image);
        graphics.CopyFromScreen(bounds.Location, Point.Empty, bounds.Size);
        image.Save(Path.Combine(directory, name + ".png"), System.Drawing.Imaging.ImageFormat.Png);
    }

    private static void Require(bool condition, string step)
    {
        if (!condition) throw new InvalidOperationException("Verificação visual falhou: " + step);
    }
}
#endif
