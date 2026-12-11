using System.Net.Http.Json;
using System.Text.Json;

namespace NixCode;

internal sealed class SettingsWindow : Form
{
    private readonly Settings options;
    private readonly bool en;
    private readonly ComboBox backend;
    private readonly ComboBox language;
    private readonly ComboBox wsl;
    private readonly TextBox runtime = Theme.Field();
    private readonly TextBox git = Theme.Field();
    private readonly TextBox endpoint = Theme.Field();
    private readonly TextBox key = Theme.Field();
    private readonly TextBox modelId = Theme.Field();
    private readonly TextBox gguf = Theme.Field();
    private readonly ComboBox profile;
    private readonly ComboBox catalog;
    private readonly CheckBox vulkan;
    private readonly CheckBox reduce;
    private readonly NumericUpDown glow = new() { Minimum = 0, Maximum = 100, Width = 65 };
    private readonly NumericUpDown calls = new() { Minimum = 2, Maximum = 30, Width = 65 };
    private readonly Label status = Theme.Label("", true);
    private readonly RichTextBox report = Theme.TextPanel();
    private readonly TextBox alias = Theme.Field();
    private readonly NumericUpDown faceSize = Measure(75, 130);
    private readonly NumericUpDown faceSpeed = Measure(60, 150);
    private readonly NumericUpDown faceExpression = Measure(0, 100);
    private readonly NumericUpDown sleepMinutes = Measure(0, 60);
    private readonly CheckBox kawaii = new() { AutoSize = true };
    private readonly CheckBox showTools = new() { AutoSize = true };
    private readonly Button[] palette = new Button[6];
    private readonly string[] models;
    private readonly string[] online;
    private int editing;
    private CancellationTokenSource? active;
    private bool closeRequested;

    public SettingsWindow(Settings options, bool en, bool startAtProfile = false, int initialSection = -1, bool checkUpdate = false)
    {
        this.options = options;
        this.en = en;
        Text = L("Configurações", "Settings") + " · NIX Code";
        BackColor = Theme.Panel;
        ForeColor = Theme.Ink;
        Font = Theme.Sans;
        StartPosition = FormStartPosition.CenterParent;
        ClientSize = new(882, 610);
        MinimumSize = new(830, 560);
        models = (string[])options.Models.Clone();
        online = (string[])options.OnlineModels.Clone();
        runtime.Text = options.Runtime;
        git.Text = options.Git;
        endpoint.Text = options.Endpoint;
        key.UseSystemPasswordChar = true;
        backend = Theme.Combo("GGUF", L("API compatível", "Compatible API"));
        backend.SelectedIndex = options.Backend == "GGUF" ? 0 : 1;
        language = Theme.Combo("Português", "English");
        language.SelectedIndex = options.Language == "en" ? 1 : 0;
        wsl = Theme.Combo("PowerShell");
        if (options.Wsl is { } distribution) { wsl.Items.Add(distribution); wsl.SelectedIndex = 1; }
        profile = Theme.Combo(L("Baixa", "Low"), L("Média", "Medium"), L("Alta", "High"));
        editing = options.Profile;
        profile.SelectedIndex = editing;
        profile.SelectedIndexChanged += (_, _) =>
        {
            ReadProfile();
            editing = profile.SelectedIndex;
            UpdateProfile();
        };
        catalog = Theme.Combo(Downloads.Models.Select(asset => $"{asset.Name} · {asset.Bytes / 1e9:0.00} GB").ToArray());
        catalog.Width = 415;
        vulkan = new CheckBox { AutoSize = true, Text = L("Tentar Vulkan", "Try Vulkan"), Checked = options.Vulkan };
        reduce = new CheckBox { AutoSize = true, Text = L("Movimento reduzido", "Reduced motion"), Checked = options.ReducedMotion };
        glow.Value = Math.Clamp(options.Glow, 0, 100);
        calls.Value = Math.Clamp(options.MaxCalls, 2, 30);
        UpdateProfile();

        var layout = new TabControl { Dock = DockStyle.Fill, Padding = new(15, 8) };
        var ai = Tab(layout, L("Inteligência", "Intelligence"));
        Add(ai, Row(L("Backend", "Backend"), backend, Theme.Button("OpenCode Go", () =>
        {
            backend.SelectedIndex = 1;
            endpoint.Text = ChatApi.OpenCodeGo.AbsoluteUri;
            modelId.Text = "glm-5.3-flash";
        }), Theme.Button("Ollama", () =>
        {
            backend.SelectedIndex = 1;
            endpoint.Text = "http://127.0.0.1:11434/v1/";
            modelId.Text = "";
        })));
        Add(ai, Row(L("Perfil", "Profile"), profile, Theme.Label(L("Cada perfil tem seu próprio modelo.", "Each profile has its own model."), true)));
        Add(ai, Row("llama-server.exe", Wide(runtime), Theme.Button(L("Escolher…", "Browse…"), () =>
            Browse(runtime, "llama-server.exe|llama-server.exe")), vulkan));
        Add(ai, Row(L("GGUF do perfil", "Profile GGUF"), Wide(gguf), Theme.Button(L("Importar…", "Import…"), () => Browse(gguf, "GGUF|*.gguf"))));
        Add(ai, Row("Endpoint", Wide(endpoint)));
        Add(ai, Row(L("Modelo da API", "API model"), Wide(modelId)));
        Add(ai, Row(L("Nova chave", "New key"), Wide(key),
            Theme.Button(L("Excluir chave", "Delete key"), () => Guard(() => WindowsCredentials.Delete(Endpoint())))));
        Add(ai, Theme.Row(Theme.Label(L("As chaves ficam no Gerenciador de Credenciais do Windows. APIs remotas podem gerar cobranças.",
            "Keys stay in Windows Credential Manager. Remote APIs can incur charges."), true)));

        var downloads = Tab(layout, L("Downloads", "Downloads"));
        Add(downloads, Row("GGUF", catalog, Theme.Button(L("Baixar ou retomar", "Download or resume"), () => _ = DownloadModelAsync()),
            Theme.Button(L("Remover", "Remove"), RemoveDownload)));
        Add(downloads, Row("llama.cpp", Theme.Button(L("Baixar runtime", "Download runtime"), () => _ = DownloadRuntimeAsync()),
            Theme.Button(L("Pausar", "Pause"), () => active?.Cancel())));
        Add(downloads, Theme.Row(Theme.Label(L("Os arquivos vêm do Hugging Face e do GitHub. O SHA-256 é verificado antes do uso.",
            "Files come from Hugging Face and GitHub. SHA-256 is verified before use."), true)));

        var system = Tab(layout, L("Sistema", "System"));
        Add(system, Row("Git", Wide(git), Theme.Button(L("Escolher…", "Browse…"), () => Browse(git, "git.exe|git.exe"))));
        Add(system, Row("Terminal", wsl, Theme.Button(L("Detectar WSL", "Detect WSL"), () => _ = DetectAsync())));
        Add(system, Row(L("Limite de chamadas por tarefa", "Model calls per task"), calls));
        Add(system, Row(L("Idioma após reiniciar", "Language after restart"), language, reduce, Theme.Label("Glow"), glow));

        var appearance = Tab(layout, L("Aparência", "Appearance"));
        var face = options.Appearance ?? new FacePreferences();
        faceSize.Value = Math.Clamp(face.Size, 75, 130);
        faceSpeed.Value = Math.Clamp(face.Speed, 60, 150);
        faceExpression.Value = Math.Clamp(face.Expression, 0, 100);
        sleepMinutes.Value = Math.Clamp(face.Sleep, 0, 60);
        kawaii.Checked = face.Kawaii;
        kawaii.Text = L("Expressões Kawaii", "Kawaii expressions");
        showTools.Checked = options.ShowTools;
        showTools.Text = L("Mostrar painel técnico", "Show tools panel");
        var original = new FacePreferences();
        string[] savedColors = [face.NormalStart, face.NormalEnd, face.OnlineStart, face.OnlineEnd,
            face.ExecutionStart, face.ExecutionEnd];
        string[] baseColors = [original.NormalStart, original.NormalEnd, original.OnlineStart, original.OnlineEnd,
            original.ExecutionStart, original.ExecutionEnd];
        for (var i = 0; i < palette.Length; i++)
            palette[i] = ColorButton(savedColors[i], baseColors[i]);
        Add(appearance, Row(L("Rosto (%)", "Face size (%)"), faceSize, Theme.Label(L("Velocidade (%)", "Speed (%)"), true),
            faceSpeed, Theme.Label(L("Expressões (%)", "Expressions (%)"), true), faceExpression));
        Add(appearance, Row(L("Sono (min; 0 desliga)", "Sleep (min; 0 off)"), sleepMinutes, kawaii, showTools));
        Add(appearance, Row(L("Gradiente de repouso", "Idle gradient"), palette[0], palette[1]));
        Add(appearance, Row(L("Gradiente online", "Online gradient"), palette[2], palette[3]));
        Add(appearance, Row(L("Gradiente de execução", "Execution gradient"), palette[4], palette[5]));
        Add(appearance, Row(L("Padrões", "Defaults"), Theme.Button(L("Restaurar rosto", "Reset face"), () =>
        {
            faceSize.Value = original.Size;
            faceSpeed.Value = original.Speed;
            faceExpression.Value = original.Expression;
            sleepMinutes.Value = original.Sleep;
            glow.Value = 70;
            kawaii.Checked = original.Kawaii;
            reduce.Checked = false;
            for (var i = 0; i < palette.Length; i++)
                SetColor(palette[i], ColorTranslator.FromHtml(baseColors[i]));
        })));

        var account = Tab(layout, L("Perfil", "Profile"));
        alias.Text = options.Alias;
        alias.MaxLength = 48;
        Add(account, Row(L("Nome neste computador", "Name on this computer"), Wide(alias)));
        Add(account, Row(L("Sobre", "About"), Theme.Label("NIX Code 1.0.0 · Windows x64 · GPL-3.0")));
        if (startAtProfile) layout.SelectedTab = account;

        var diagnostics = Tab(layout, L("Diagnóstico", "Diagnostics"));
        if (initialSection >= 0 && initialSection < layout.TabCount) layout.SelectedIndex = initialSection;
        Shown += (_, _) =>
        {
            DarkTitleBar.Apply(Handle, transient: true);
            if (checkUpdate) _ = CheckUpdatesAsync();
        };
        diagnostics.Controls.Add(report);
        report.BringToFront();
        var actions = Row(L("Windows", "Windows"),
            Theme.Button(L("Gerar diagnóstico", "Generate report"), () => Guard(() =>
            {
                report.Text = Diagnostics.Hardware(options, en);
            })),
            Theme.Button(L("Verificar atualizações", "Check updates"), () => _ = CheckUpdatesAsync()),
            Theme.Button("Feedback", () => Guard(() => MainWindow.OpenLink(new Uri(Settings.OfficialRepo + "/issues/new?labels=platform%3Awindows")))));
        diagnostics.Controls.Add(actions);
        actions.BringToFront();

        var save = Theme.Button(L("Salvar", "Save"), Save, true);
        var bottom = Theme.Row(save, Theme.Button(L("Fechar", "Close"), Close), status);
        bottom.Dock = DockStyle.Bottom;
        Controls.Add(layout);
        Controls.Add(bottom);
        FormClosing += (_, e) =>
        {
            if (active is not null) { e.Cancel = true; closeRequested = true; active.Cancel(); }
        };
    }

    private string L(string pt, string english) => en ? english : pt;

    private static TabPage Tab(TabControl tabs, string title)
    {
        var page = new TabPage(title) { BackColor = Theme.Panel, AutoScroll = true };
        tabs.TabPages.Add(page);
        return page;
    }

    private static void Add(TabPage page, Control row)
    {
        page.Controls.Add(row);
        row.BringToFront();
    }

    private static Control Row(string name, params Control[] items)
    {
        var label = Theme.Label(name, true);
        label.AutoSize = false;
        label.Size = new Size(147, 24);
        return Theme.Row([label, ..items]);
    }

    private static NumericUpDown Measure(int min, int max) => new() { Minimum = min, Maximum = max, Width = 66 };

    private Button ColorButton(string color, string original)
    {
        if (color is not { Length: 7 } || color[0] != '#' || !color.Skip(1).All(Uri.IsHexDigit))
            color = original;
        var button = Theme.Button(color, () => { });
        SetColor(button, ColorTranslator.FromHtml(color));
        button.Click += (_, _) =>
        {
            using var picker = new ColorDialog { Color = button.BackColor, FullOpen = true };
            if (picker.ShowDialog(this) == DialogResult.OK) SetColor(button, picker.Color);
        };
        return button;
    }

    private static void SetColor(Button button, Color color)
    {
        button.BackColor = color;
        button.ForeColor = color.GetBrightness() > 0.55f ? Color.Black : Color.White;
        button.Text = $"#{color.R:X2}{color.G:X2}{color.B:X2}";
    }

    private static TextBox Wide(TextBox field) { field.Width = 445; return field; }

    private void ReadProfile()
    {
        models[editing] = gguf.Text.Trim();
        online[editing] = modelId.Text.Trim();
    }
    private void UpdateProfile() { gguf.Text = models[editing]; modelId.Text = online[editing]; }

    private static void Browse(TextBox field, string filter)
    {
        using var picker = new OpenFileDialog { Filter = filter, CheckFileExists = true };
        if (picker.ShowDialog() == DialogResult.OK) field.Text = picker.FileName;
    }

    private Uri Endpoint() => ChatApi.Validate(new Uri(endpoint.Text.Trim(), UriKind.Absolute));

    private void Save() => Guard(() =>
    {
        if (active is not null) return;
        var isGguf = backend.SelectedIndex == 0;
        if (!isGguf || !string.IsNullOrEmpty(key.Text))
        {
            var uri = Endpoint();
            if (!string.IsNullOrEmpty(key.Text)) WindowsCredentials.Write(uri, key.Text);
            options.Endpoint = uri.AbsoluteUri;
        }
        ReadProfile();
        options.Backend = isGguf ? "GGUF" : "API";
        options.Models = (string[])models.Clone();
        options.OnlineModels = (string[])online.Clone();
        options.Profile = editing;
        options.Runtime = runtime.Text.Trim();
        options.Git = git.Text.Trim();
        options.Wsl = wsl.SelectedIndex > 0 ? (string?)wsl.SelectedItem : null;
        options.Vulkan = vulkan.Checked;
        options.ReducedMotion = reduce.Checked;
        options.Glow = (int)glow.Value;
        options.Language = language.SelectedIndex == 1 ? "en" : "pt";
        options.MaxCalls = (int)calls.Value;
        options.Alias = alias.Text.Trim();
        options.ShowTools = showTools.Checked;
        options.Appearance = new((int)faceSize.Value, (int)faceSpeed.Value, (int)faceExpression.Value,
            (int)sleepMinutes.Value, kawaii.Checked, palette[0].Text, palette[1].Text, palette[2].Text,
            palette[3].Text, palette[4].Text, palette[5].Text);
        options.Save();
        DialogResult = DialogResult.OK;
    });

    private Task DownloadModelAsync() => RunAsync(async (ct, progress) =>
    {
        var slot = editing;
        var chosen = Downloads.Models[catalog.SelectedIndex];
        var path = await Downloads.GetAsync(chosen, Path.Combine(Settings.StatePath, "models"), progress, ct);
        if (slot == editing) gguf.Text = path;
        else models[slot] = path;
        status.Text = L("Modelo verificado e selecionado para este perfil.", "Model verified and selected for this profile.");
    });

    private Task DownloadRuntimeAsync() => RunAsync(async (ct, progress) =>
    {
        runtime.Text = await Downloads.GetLlamaAsync(Settings.StatePath, vulkan.Checked, progress, ct);
        status.Text = L("Runtime verificado e selecionado.", "Runtime verified and selected.");
    });

    private Task DetectAsync() => RunAsync(async (ct, progress) =>
    {
        var previous = wsl.SelectedItem as string;
        var result = await Diagnostics.WslAsync(ct);
        wsl.Items.Clear();
        wsl.Items.Add("PowerShell");
        wsl.Items.AddRange(result.Names);
        wsl.SelectedItem = previous;
        if (wsl.SelectedIndex < 0) wsl.SelectedIndex = 0;
        status.Text = result.Names.Length > 0 ? string.Join(", ", result.Names) : result.Label;
        report.Text = result.Label;
        if (wsl.SelectedIndex > 0 && wsl.SelectedItem is string selected)
        {
            var who = await ProcessRunner.RunAsync(
                new(ProcessRunner.SystemExecutable("wsl.exe"), ["--distribution", selected, "--exec", "/usr/bin/id", "-un"],
                    Environment.GetFolderPath(Environment.SpecialFolder.Windows)),
                null, TimeSpan.FromSeconds(15), ct);
            if (who.ExitCode == 0) report.AppendText("\nWSL · " + who.Stdout.Trim());
        }
    });

    private Task CheckUpdatesAsync() => RunAsync(async (ct, progress) =>
    {
        using var client = new HttpClient { MaxResponseContentBufferSize = 2_000_000 };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("NIX-Code/1.0");
        var path = Settings.OfficialRepo.Replace("https://github.com/", "https://api.github.com/repos/", StringComparison.Ordinal);
        using var doc = await client.GetFromJsonAsync<JsonDocument>(path + "/releases?per_page=30", ct)
            ?? throw new IOException("O GitHub não respondeu.");
        var version = new Version(1, 0, 0);
        foreach (var release in doc.RootElement.EnumerateArray())
        {
            var tag = release.GetProperty("tag_name").GetString() ?? "";
            const string prefix = "nix-code-v";
            if (tag.StartsWith(prefix, StringComparison.Ordinal) &&
                Version.TryParse(tag[prefix.Length..], out var candidate) && candidate > version &&
                !release.GetProperty("draft").GetBoolean()) version = candidate;
        }
        if (version > new Version(1, 0, 0))
        {
            var url = new Uri(Settings.OfficialRepo + "/releases/tag/nix-code-v" + version);
            if (MessageBox.Show(this, L($"NIX Code {version} disponível. Abrir a release oficial?",
                $"NIX Code {version} is available. Open its official release?"), "NIX Code",
                MessageBoxButtons.YesNo) == DialogResult.Yes) MainWindow.OpenLink(url);
        }
        else status.Text = L("Nenhuma versão Windows mais recente encontrada.", "No newer Windows version found.");
    });

    private void RemoveDownload() => Guard(() =>
    {
        if (active is not null) return;
        var asset = Downloads.Models[catalog.SelectedIndex];
        var file = Path.Combine(Settings.StatePath, "models", asset.Name);
        if (!File.Exists(file)) return;
        if (MessageBox.Show(this, L("Remover o modelo baixado?", "Remove the downloaded model?"),
            "NIX Code", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
        File.Delete(file);
        for (var i = 0; i < models.Length; i++)
            if (string.Equals(models[i], file, StringComparison.OrdinalIgnoreCase)) models[i] = "";
        if (string.Equals(gguf.Text, file, StringComparison.OrdinalIgnoreCase)) gguf.Clear();
    });

    private async Task RunAsync(Func<CancellationToken, IProgress<int>, Task> run)
    {
        if (active is not null) return;
        using var task = new CancellationTokenSource(TimeSpan.FromMinutes(60));
        active = task;
        try { await run(task.Token, new Progress<int>(percent => status.Text = $"{percent}%")); }
        catch (OperationCanceledException) { status.Text = L("Operação interrompida.", "Operation stopped."); }
        catch (Exception ex) { status.Text = ex.Message; }
        finally
        {
            active = null;
            if (closeRequested) BeginInvoke(Close);
        }
    }

    private void Guard(Action work)
    {
        try { work(); }
        catch (Exception ex) { status.Text = ex.Message; }
    }
}
