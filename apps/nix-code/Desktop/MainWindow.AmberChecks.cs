#if DEBUG
using System.Text.Json;

namespace NixCode;

internal sealed partial class MainWindow
{
    internal void EnableAmberChecks(string output)
    {
        Shown += async (_, _) =>
        {
            Directory.CreateDirectory(output);
            using var deadline = new CancellationTokenSource(TimeSpan.FromMinutes(4));
            var ct = deadline.Token;
            var report = Path.Combine(output, "matriz-windows.txt");
            void Log(string value) => File.AppendAllText(report, value + Environment.NewLine);
            async Task Check(string name, Func<Task> action)
            {
                try { await action(); Log(name + " · PASSOU"); }
                catch (Exception error) { Log(name + " · FALHOU · " + error.Message); }
            }
            void Shot(string name)
            {
                CaptureAmberWindow(output, name);
                if (!File.Exists(Path.Combine(output, name + ".png"))) Log("Captura indisponível: " + name);
            }
            void Layout(int w, int h)
            {
                var area = Screen.FromControl(this).WorkingArea;
                ClientSize = new Size(Math.Min(Ui(w), area.Width - Ui(12)), Math.Min(Ui(h), area.Height - Ui(12)));
                Location = new Point(area.Left + (area.Width - Width) / 2, area.Top + (area.Height - Height) / 2);
                PerformLayout();
            }
            int Dip(int px) => (int)Math.Round(px * 96.0 / DeviceDpi);

            try
            {
                await face.WaitUntilReadyForCheckAsync(ct);
                Layout(1440, 798);
                Activate();
                await Task.Delay(350, ct);
                Shot("01-tela-inicial");
                Log($"Windows {Environment.OSVersion.Version} · DPI {DeviceDpi} · monitores {Screen.AllScreens.Length} · " +
                    $"área útil {Screen.FromControl(this).WorkingArea.Size} · contraste {SystemInformation.HighContrast}");
                await Check("W01 · dimensões no DPI disponível e maximizar/restaurar", async () =>
                {
                    Log($"Cliente {Dip(ClientSize.Width)} × {Dip(ClientSize.Height)} DIP · barra {Dip(TitleHeight)} · " +
                        $"rail {Dip(navRail.Width)} · sidebar {Dip(navigation.Width)} · largura do card {Dip(composer.Width)}");
                    Require(Math.Abs(Dip(TitleHeight) - 42) <= 1 && Math.Abs(Dip(navRail.Width) - 54) <= 1 &&
                        Math.Abs(Dip(navigation.Width) - 278) <= 2 && Math.Abs(Dip(composer.Width) - 840) <= 2,
                        "medidas do shell");
                    WindowState = FormWindowState.Maximized;
                    await Task.Delay(150, ct);
                    Require(WindowState == FormWindowState.Maximized && faceHost.Width > Ui(100), "maximização");
                    WindowState = FormWindowState.Normal;
                    Layout(1440, 798);
                });
                await Check("W02 · larguras, painéis e alcance do compositor", async () =>
                {
                    foreach (var (w, h) in new[] { (1920, 1080), (1280, 720), (820, 680), (570, 640), (550, 560), (430, 550) })
                    {
                        Layout(w, h);
                        await Task.Delay(80, ct);
                        var card = composer.Controls[0];
                        var bounds = card.RectangleToScreen(card.ClientRectangle);
                        var controls = Descendants(card).OfType<FluentButton>().Cast<Control>().Append(taskInput).ToList();
                        foreach (var item in controls)
                            Require(bounds.Contains(item.RectangleToScreen(item.ClientRectangle)), "alcance de " + item.AccessibleName);
                        var actions = controls.Take(controls.Count - 1).Select(item => item.RectangleToScreen(item.ClientRectangle)).ToArray();
                        for (var i = 0; i < actions.Length; i++)
                            for (var j = i + 1; j < actions.Length; j++)
                                Require(!actions[i].IntersectsWith(actions[j]), $"ações sobrepostas em {w} DIP");
                        Require(Dip(card.Height) == (NarrowWindow ? 106 : 107), "altura do compositor");
                        Log($"Pedido {w}×{h} · cliente {Dip(ClientSize.Width)}×{Dip(ClientSize.Height)} · card {Dip(card.Width)}×{Dip(card.Height)} DIP");
                        if (!NarrowWindow) continue;
                        Require(!navigation.Visible, "painel inicia recolhido");
                        OpenNavigationOverlay(navigationToggle);
                        Require(navigation.Bottom <= PointToClient(composer.PointToScreen(Point.Empty)).Y, "painel acima do compositor");
                        if (w == 430) Shot("11-compacto-painel");
                        CloseNavigationOverlay(true);
                    }
                    foreach (var preferred in new[] { true, false })
                    {
                        options.ShowSidebar = preferred;
                        Layout(820, 680);
                        Layout(570, 640);
                        Layout(820, 680);
                        Require(navigation.Visible == preferred, "preferência sidebar acoplada");
                    }
                    options.ShowSidebar = true;
                    Layout(430, 550);
                    SetToolsVisible(true);
                    Require(toolsPane.Visible && composer.Controls[0].Width >= Ui(340), "painel de ferramentas compacto");
                    Shot("12-compacto-ferramentas");
                    SetToolsVisible(false);
                });
                await Check("W03 · geometria GDI de compositor, Glass e Home", () =>
                {
                    foreach (var dip in new[] { AmberTheme.ComposerRadius, AmberTheme.FlyoutRadius, AmberTheme.HomeRadius })
                    {
                        var radius = dip * DeviceDpi / 96f;
                        using var path = AmberTheme.Rounded(new RectangleF(0, 0, Ui(250), Ui(100)), radius);
                        Require(Math.Abs(path.PathPoints[0].Y - radius) < 0.05f, $"raio de {dip} DIP no contorno");
                    }
                    return Task.CompletedTask;
                });
                await Check("W04 · título quente e caminho Acrylic", async () =>
                {
                    Layout(1440, 798);
                    var file = (ToolStripMenuItem)titleMenu.Items[0];
                    file.ShowDropDown();
                    await Task.Delay(230, ct);
                    Shot("07-menu-arquivo");
                    Log($"Título opaco {Theme.TitleSurface.R:X2}{Theme.TitleSurface.G:X2}{Theme.TitleSurface.B:X2} · Acrylic aceito pelo DWM {file.DropDown.Tag is true}");
                    file.HideDropDown();
                    account.PerformClick();
                    await Task.Delay(200, ct);
                    Shot("08-menu-perfil");
                    DismissActiveMenu();
                });
                await Check("W05 · limites dos dois níveis em compacto", async () =>
                {
                    foreach (var (w, h) in new[] { (430, 550), (550, 560), (820, 680), (1280, 720), (430, 350) })
                    {
                        Layout(w, h);
                        sessionPicker.PerformClick();
                        if (ToolStripManagerActiveMenu() is not ContextMenuStrip session) throw new InvalidOperationException("Sessão não visível");
                        var permissions = (ToolStripMenuItem)session.Items[1];
                        try
                        {
                            permissions.ShowDropDown();
                            await Task.Delay(160, ct);
                            var limits = ComposerMenuArea();
                            var flyout = permissions.DropDown.Bounds;
                            Log($"{w} × {h} DIP · área {limits} · menu {session.Bounds} · submenu {flyout}");
                            if (w == 430 && h == 550) Shot("13-permissoes-compacto");
                            Require(limits.Contains(session.Bounds) && limits.Contains(flyout), "menus dentro da região útil");
                        }
                        finally { permissions.HideDropDown(); session.Close(); }
                    }
                });
                await Check("W07 · Configurações, foco, histórico, rascunho e persistência", async () =>
                {
                    Layout(1440, 798);
                    EditSettings(SettingsSection.Appearance);
                    await Task.Delay(170, ct);
                    Shot("09-configuracoes-aparencia");
                    var settings = settingsView!;
                    Layout(430, 550);
                    OpenNavigationOverlay(navigationToggle);
                    Require(settingsTabStops.Count > 0 && settingsTabStops.All(item => !item.TabStop), "Tab ignora detalhe encoberto");
                    Require(settings.CheckSearch(), "busca sem acento");
                    Shot("14-configuracoes-compacto");
                    CloseNavigationOverlay(true);
                    Require(navigationToggle?.Focused == true, "foco no acionador após dispensa");
                    GoHome();
                    conversationView.Show(Enumerable.Range(1, 12).SelectMany(i => new[] {
                        new Message("user", "Mensagem de teste " + i), new Message("assistant", "Resposta de teste " + i)
                    }).ToArray(), "Teste");
                    taskInput.Text = "Rascunho antes de abrir Configurações";
                    conversationView.ScrollOffset = Ui(180);
                    var saved = conversationView.ScrollOffset;
                    EditSettings(SettingsSection.Appearance);
                    GoHome();
                    Require(taskInput.Text.StartsWith("Rascunho", StringComparison.Ordinal) && conversationView.ScrollOffset == saved && taskInput.Focused,
                        "restauro de rascunho, rolagem e foco");
                    using var probe = new SettingsView(Settings.Load(), en, SettingsSection.Providers);
                    Require(probe.CheckSettingsPersistence(), "persistência com perfil isolado");
                    conversationView.Show(conversation, "Teste");
                    taskInput.Clear();
                });
                await Check("W08 · encaminhamento do seletor e legado", async () =>
                {
                    Layout(1440, 798);
                    var profile = options.Profile;
                    modelPicker.PerformClick();
                    await Task.Delay(180, ct);
                    Shot("10-seletor-inteligencia");
                    var menu = ToolStripManagerActiveMenu();
                    Require(menu is not null && menu.Items.Cast<ToolStripItem>().Take(4).Select(item => item.Text)
                        .SequenceEqual(new[] { "Cookie", "Coffee", "Mocha", "Espresso" }) && options.Profile == profile, "nomes e seleção legada");
                    DismissActiveMenu();
                    try
                    {
                        profiles.SelectedIndex = (profile + 1) % profiles.Items.Count;
                        Require(Settings.Load().Profile == profiles.SelectedIndex, "persistência da seleção real legada");
                    }
                    finally { profiles.SelectedIndex = profile; }
                });
                await Check("W06 · sono de 1 minuto por inatividade e despertar por entrada", async () =>
                {
                    Layout(1440, 798);
                    options.Appearance = options.Appearance with { Sleep = 1 };
                    PopulateStatus();
                    taskInput.Text = "x";
                    taskInput.Clear();
                    var awake = await face.SnapshotForCheckAsync(ct);
                    Require(awake.GetProperty("sleepPhase").GetString() == "awake", "estado inicial acordado");
                    JsonElement sleeping = default;
                    var until = Environment.TickCount64 + 85_000;
                    while (Environment.TickCount64 < until)
                    {
                        await Task.Delay(600, ct);
                        sleeping = await face.SnapshotForCheckAsync(ct);
                        if (sleeping.GetProperty("sleepPhase").GetString() == "sleeping" &&
                            sleeping.GetProperty("zzzOpacity").GetDouble() > 0.4) break;
                    }
                    Require(sleeping.GetProperty("sleepPhase").GetString() == "sleeping" &&
                        !sleeping.GetProperty("sleepPreviewActive").GetBoolean(), "sono real reportado pelo motor");
                    Log("Dormindo: " + sleeping.GetRawText());
                    Shot("06-sleeping-mode");
                    await face.CaptureForCheckAsync(Path.Combine(output, "rosto-sono.png"));
                    taskInput.Text = "Entrada no compositor";
                    await Task.Delay(2400, ct);
                    var waking = await face.SnapshotForCheckAsync(ct);
                    Require(waking.GetProperty("sleepPhase").GetString() == "awake", "despertar pela entrada");
                    Log("Despertar: " + waking.GetRawText());
                    Shot("15-despertar");
                });
                await Check("W08 · envio GGUF com resposta real e Thinking Mode", async () =>
                {
                    if (!File.Exists(options.Runtime) || !File.Exists(options.Models[options.Profile]))
                        throw new InvalidOperationException("runtime e modelo do perfil de teste indisponíveis");
                    NewChat();
                    mode.SelectedIndex = 1;
                    taskInput.Text = "Escreva uma frase curta e direta sobre o céu azul em português.";
                    Stage stage = Stage.Idle;
                    visualObserved = activity => stage = activity.Stage;
                    try
                    {
                        var turn = StartAsync();
                        var captured = false;
                        while (!turn.IsCompleted)
                        {
                            await Task.Delay(500, ct);
                            if (!captured && stage == Stage.Planning)
                            {
                                Shot("03-thinking-mode");
                                captured = true;
                            }
                        }
                        await turn;
                        Require(stage == Stage.Completed && conversation.LastOrDefault()?.Role == "assistant", "resposta do GGUF");
                        Shot("02-conversa-ativa");
                        Log("Resposta do modelo: " + conversation.Last().Content);
                    }
                    finally { visualObserved = null; }
                });
                await Check("W06 · PowerShell real autorizado e paleta verde", async () =>
                {
                    if (workspace is null) throw new InvalidOperationException("workspace de teste ausente");
                    Require(await RunProbeAsync(null, "power", output, ct), "processo e paleta de execução");
                });
                await Check("W08 · cancelar pelo compositor e restaurar envio", async () =>
                {
                    if (workspace is null) throw new InvalidOperationException("workspace de teste ausente");
                    var runner = new ToolRegistry(workspace, options.DetectGit(), null, AddTerminal, en);
                    var cancelled = false;
                    await WorkAsync(async cancellation =>
                    {
                        var pending = runner.InvokeAsync(new("shell", new Dictionary<string, string> { ["command"] = "Start-Sleep -Seconds 10" }),
                            Permission.Assisted, _ => Task.FromResult(true), cancellation, SetState);
                        await Task.Delay(400, ct);
                        Require(stop.Enabled && sendButton?.Enabled == false, "estados dos botões em andamento");
                        stop.Focus();
                        stop.PerformClick();
                        try { await pending; }
                        catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { cancelled = true; throw; }
                    });
                    Require(cancelled && !stop.Enabled && sendButton?.Enabled == true && taskInput.Focused,
                        "cancelamento, estados e retorno do foco");
                });
                await Check("W06 · pesquisa pública e paleta azul", async () =>
                {
                    var lookup = RunPublicSourceProbeAsync(ct);
                    var blue = await CaptureDuringAsync(lookup, "rosto-online", output);
                    Require((await lookup).Count > 0 && blue, "resposta da Wikipédia e paleta de pesquisa");
                });
            }
            catch (Exception error) { Log(error.ToString()); }
            finally { Log("Fim da execução local"); Close(); }
        };
    }

    private ToolStripDropDown? ToolStripManagerActiveMenu() => amberActiveMenu;
    private void DismissActiveMenu() => amberActiveMenu?.Close();
    private ToolStripDropDown? amberActiveMenu;
}
#endif
