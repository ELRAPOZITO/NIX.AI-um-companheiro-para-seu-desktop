using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;

namespace NixCode;

internal enum SettingsSection { Profile, General, Models, Providers, Downloads, Appearance, System, Diagnostics }

internal sealed class SettingsView : UserControl
{
    private readonly Settings options;
    private readonly bool en;
    private readonly SettingsChoice backend;
    private readonly SettingsChoice language;
    private readonly SettingsChoice wsl;
    private readonly TextBox runtime = Theme.Field();
    private readonly TextBox git = Theme.Field();
    private readonly TextBox endpoint = Theme.Field();
    private readonly TextBox key = Theme.Field();
    private readonly TextBox modelId = Theme.Field();
    private readonly TextBox gguf = Theme.Field();
    private readonly SettingsChoice profile;
    private readonly SettingsChoice catalog;
    private readonly SettingsSwitch vulkan = new();
    private readonly SettingsSwitch reduce = new();
    private readonly SettingsNumber glow = new(0, 100);
    private readonly SettingsNumber calls = new(2, 30);
    private readonly Label status = Theme.Label("", true);
    private readonly RichTextBox report = Theme.TextPanel();
    private readonly TextBox alias = Theme.Field();
    private readonly SettingsNumber faceSize = new(75, 130);
    private readonly SettingsNumber faceSpeed = new(60, 150);
    private readonly SettingsNumber faceExpression = new(0, 100);
    private readonly SettingsNumber sleepMinutes = new(0, 60);
    private readonly SettingsSwitch kawaii = new();
    private readonly SettingsSwitch showTools = new();
    private readonly SettingsSwatch[] palette = new SettingsSwatch[6];
    private readonly string[] models;
    private readonly string[] online;
    private int editing;
    private CancellationTokenSource? active;
    private bool closeRequested;

    private readonly ScrollViewport viewport = new ScrollViewport { ScrollbarWidth = 10, RestingThumbWidth = 6 }.WithColors(() => Theme.Canvas);
    private readonly ScrollViewport categoryViewport = new ScrollViewport { ScrollbarWidth = 10, RestingThumbWidth = 6 }.WithColors(() => Theme.Panel);
    private readonly Panel content = new Panel().WithColors(() => Theme.Canvas);
    private readonly Panel categoryList = new AmberSurfacePanel();
    private readonly TextBox search = Theme.Field();
    private readonly Label title = new SettingsHeading();
    private readonly Label subtitle = Theme.Label("", true);
    private readonly Label noResults = Theme.Label("", true);
    private readonly Dictionary<SettingsSection, Page> pages = [];
    private readonly List<(Label Label, SettingsSection[] Sections)> groups = [];
    private readonly Panel footer = new Panel { Dock = DockStyle.Bottom }.WithColors(() => Theme.Canvas);
    private readonly RoundedSurface searchSurface;
    private SettingsSection section;
    private bool sectionSelected;
    private bool compactLayout;
    private bool arranging;
    private readonly Panel navigationHeader = new AmberSurfacePanel { Dock = DockStyle.Top };
    private readonly Label navigationTitle = Theme.Label("");
    private readonly FluentButton categories;
    private readonly Panel compactHeader = new() { Dock = DockStyle.Top };
    internal readonly Panel Navigation = new AmberSurfacePanel { Dock = DockStyle.Fill };
    public event Action? Saved;
    public event Action? CloseRequested;
    public event Action<Control>? CategoriesRequested;
    public event Action? CategorySelected;

    private sealed record Page(FluentButton Link, string Detail, string Keywords, SettingsRows[] Rows);

    public SettingsView(Settings options, bool en, SettingsSection initialSection)
    {
        this.options = options;
        this.en = en;
        Dock = DockStyle.Fill;
        this.WithColors(() => Theme.Canvas, () => Theme.Ink);
        Font = SettingsStyle.Body;
        ApplySettingsMotion(options.ReducedMotion);
        models = (string[])options.Models.Clone();
        online = (string[])options.OnlineModels.Clone();
        runtime.Text = options.Runtime;
        git.Text = options.Git;
        endpoint.Text = options.Endpoint;
        key.UseSystemPasswordChar = true;
        endpoint.TextChanged += (_, _) => key.Clear();
        backend = new("GGUF", L("API compatível", "Compatible API"));
        backend.SelectedIndex = options.Backend == "GGUF" ? 0 : 1;
        language = new("Português (Brasil)", "English");
        language.SelectedIndex = options.Language == "en" ? 1 : 0;
        wsl = new("PowerShell");
        if (options.Wsl is { } distribution) { wsl.Items.Add(distribution); wsl.SelectedIndex = 1; }
        profile = new(L("Baixa", "Low"), L("Média", "Medium"), L("Alta", "High"));
        editing = options.Profile;
        profile.SelectedIndex = editing;
        profile.SelectedIndexChanged += (_, _) =>
        {
            ReadProfile();
            editing = profile.SelectedIndex;
            UpdateProfile();
        };
        var hwReport = HardwareAdvisor.Analyze(Settings.StatePath);
        catalog = new(Downloads.Models.Select(asset =>
        {
            var rec = hwReport.Models.FirstOrDefault(m => m.Name == asset.Name);
            var badge = rec is null ? ""
                : rec.Recommended ? L(" · ★ Recomendado", " · ★ Recommended")
                : rec.Tier == "fast" ? L(" · Rápido", " · Fast")
                : rec.Tier == "max" ? L(" · Máxima", " · Max")
                : rec.Fit is "too_heavy" or "no_disk" ? L(" · Pesado", " · Heavy") : "";
            return $"{asset.Name} · {asset.Bytes / 1e9:0.00} GB{badge}";
        }).ToArray());
        var recommendedIndex = Array.FindIndex(Downloads.Models, a => a.Name == hwReport.RecommendedModelName);
        if (recommendedIndex >= 0) catalog.SelectedIndex = recommendedIndex;
        vulkan.Checked = options.Vulkan;
        reduce.Checked = options.ReducedMotion;
        reduce.CheckedChanged += (_, _) => ApplySettingsMotion(reduce.Checked);
        glow.Value = options.Glow;
        calls.Value = options.MaxCalls;
        showTools.Checked = options.ShowTools;
        alias.Text = options.Alias;
        alias.MaxLength = 48;
        UpdateProfile();

        var storeInfo = StoreRuntime.Detect("NIX Code", Settings.StatePath);
        PageFor(SettingsSection.Profile, FluentIcon.Person, L("Perfil local", "Local profile"),
            L("Personalize seu nome neste computador e consulte a versão do NIX Amber.", "Change your name on this computer and check the NIX Amber version."), "conta account avatar sobre about nome name",
            Row(L("Nome de exibição", "Display name"), L("Aparece no menu do avatar. As iniciais acompanham o nome.", "Shown in the avatar menu. Initials follow your name."), Field(alias)),
            Row(L("Sobre o NIX Amber", "About NIX Amber"),
                storeInfo.IsPackagedMsix
                    ? "NIX Amber 1.0.0 · Microsoft Store Edition (MSIX x64) · GPL-3.0"
                    : "NIX Amber 1.0.0 · Windows x64 (Standalone) · GPL-3.0"));

        PageFor(SettingsSection.General, FluentIcon.Settings, L("Geral", "General"),
            L("Ajuste o idioma, a área de trabalho e os atalhos do aplicativo.", "Manage language, workspace layout and keyboard shortcuts."), "idioma language atalhos shortcuts acessibilidade",
            Row(L("Idioma", "Language"), L("A alteração entra em vigor ao reiniciar o aplicativo.", "The change takes effect after restarting the application."), language),
            Row(L("Mostrar ferramentas", "Show tools"), L("Exibe o painel técnico do lado da conversa.", "Show the technical panel next to the conversation."), showTools),
            Row(L("Atalhos de teclado", "Keyboard shortcuts"), "",
                new SettingsShortcuts((L("Novo chat", "New chat"), ["Ctrl", "N"]),
                    (L("Pesquisar", "Search"), ["Ctrl", "K"]),
                    (L("Escrever no chat", "Write in chat"), ["Ctrl", "L"]),
                    (L("Configurações", "Settings"), ["Ctrl", ","]),
                    (L("Tela cheia", "Full screen"), ["F11"]))));

        PageFor(SettingsSection.Models, FluentIcon.Model, L("Modelos locais", "Local models"),
            L("Configure a inteligência do NIX e os modelos GGUF de cada perfil.", "Configure the NIX engine and GGUF models for each profile."), "inteligência intelligence llama servidor gguf gpu vulkan backend",
            Row(L("Backend", "Engine"), L("Use GGUF local ou uma API compatível.", "Use local GGUF or a compatible API."), backend),
            Row(L("Perfil de inteligência", "Intelligence profile"), L("Cada perfil guarda seu próprio modelo local e online.", "Each profile has its own local and online model."), profile),
            Row("llama-server.exe", L("Executável que carrega o modelo local.", "Executable that loads the local model."), Field(runtime),
                Action(L("Escolher…", "Browse…"), () => Browse(runtime, "llama-server.exe|llama-server.exe"))),
            Row(L("GGUF do perfil", "Profile GGUF"), L("Selecione o arquivo de modelo para o perfil escolhido.", "Select the model file for the chosen profile."), Field(gguf),
                Action(L("Importar…", "Import…"), () => Browse(gguf, "GGUF|*.gguf"))),
            Row("Vulkan", L("Tenta usar a GPU do computador ao executar o modelo local.", "Try using the computer's GPU to run the local model."), vulkan));

        PageFor(SettingsSection.Providers, FluentIcon.Globe, L("Provedores online", "Online providers"),
            L("Conecte o NIX ao OpenCode Go, ao Ollama ou a outra API compatível.", "Connect NIX to OpenCode Go, Ollama or another compatible API."), "api chave senha credencial credential endpoint opencode ollama deepseek glm",
            Row(L("Predefinições", "Presets"), L("Preenche o endpoint e habilita o backend de API.", "Fill in the endpoint and enable the API engine."),
                Action("OpenCode Go", () => SelectProvider(ChatApi.OpenCodeGo.AbsoluteUri, "glm-5.3-flash")),
                Action("Ollama", () => SelectProvider("http://127.0.0.1:11434/v1/", ""))),
            Row("Endpoint", L("Endereço da API compatível, normalmente terminado em /v1/.", "Compatible API address, usually ending in /v1/."), Field(endpoint)),
            Row(L("Modelo da API", "API model"), L("Identificador do modelo para o perfil selecionado.", "Model identifier for the selected profile."), Field(modelId)),
            Row(L("Nova chave da API", "New API key"),
                L("Salva com o endpoint no Gerenciador de Credenciais do Windows. APIs remotas podem gerar cobranças.",
                  "Saved with the endpoint in Windows Credential Manager. Remote APIs can incur charges."), Field(key),
                Action(L("Excluir chave", "Delete key"), () => Guard(() =>
                {
                    WindowsCredentials.Delete(Endpoint());
                    key.Clear();
                    status.Text = L("Chave removida para este endpoint.", "Key removed for this endpoint.");
                }))));

        PageFor(SettingsSection.Downloads, FluentIcon.Download, "Downloads",
            L("Gerencie modelos e o runtime local. Os arquivos baixados passam por verificação SHA-256.", "Manage models and the local runtime. Downloads are verified with SHA-256."), "baixar retomar remover armazenamento storage hugging face llama hardware recomendação",
            Row(L("Recomendação do hardware", "Hardware recommendation"), hwReport.Summary),
            Row(L("Catálogo GGUF", "GGUF catalog"), L("Escolha o modelo para baixar, retomar ou remover.", "Choose the model to download, resume or remove."), catalog,
                Action(L("Baixar ou retomar", "Download or resume"), () => _ = DownloadModelAsync()), Action(L("Remover", "Remove"), RemoveDownload)),
            Row("llama.cpp", L("Baixe o runtime ou pause a transferência em andamento.", "Download the runtime or pause the current transfer."),
                Action(L("Baixar runtime", "Download runtime"), () => _ = DownloadRuntimeAsync()), Action(L("Pausar", "Pause"), () => active?.Cancel())));

        var face = options.Appearance ?? new FacePreferences();
        var original = new FacePreferences();
        faceSize.Value = face.Size;
        faceSpeed.Value = face.Speed;
        faceExpression.Value = face.Expression;
        sleepMinutes.Value = face.Sleep;
        kawaii.Checked = face.Kawaii;
        string[] savedColors = [face.NormalStart, face.NormalEnd, face.OnlineStart, face.OnlineEnd, face.ExecutionStart, face.ExecutionEnd];
        string[] baseColors = [original.NormalStart, original.NormalEnd, original.OnlineStart, original.OnlineEnd, original.ExecutionStart, original.ExecutionEnd];
        for (var i = 0; i < palette.Length; i++) palette[i] = ColorButton(savedColors[i], baseColors[i]);
        PageFor(SettingsSection.Appearance, FluentIcon.Appearance, L("Aparência", "Appearance"),
            L("Ajuste o rosto, o brilho e o movimento do NIX.", "Adjust the NIX face, glow and motion."), "personalização animações face expressão brilho glow tema paleta accessibility",
            Row(L("Movimento reduzido", "Reduced motion"), L("Respeita sua preferência por efeitos visuais mais suaves.", "Use gentler visual effects."), reduce),
            Row(L("Brilho ambiente (%)", "Ambient glow (%)"), L("Intensidade da luz ao redor do rosto.", "Light intensity around the face."), glow),
            Row(L("Tamanho do rosto (%)", "Face size (%)"), "", faceSize),
            Row(L("Velocidade das animações (%)", "Animation speed (%)"), "", faceSpeed),
            Row(L("Intensidade das expressões (%)", "Expression intensity (%)"), "", faceExpression),
            Row(L("Sono após inatividade (min)", "Sleep after inactivity (min)"), L("Use 0 para desativar o sono automático.", "Set to 0 to disable automatic sleep."), sleepMinutes),
            Row(L("Expressões Kawaii", "Kawaii expressions"), "", kawaii),
            Row(L("Gradiente de repouso", "Idle gradient"), "", palette[0], palette[1]),
            Row(L("Gradiente online", "Online gradient"), "", palette[2], palette[3]),
            Row(L("Gradiente de execução", "Execution gradient"), "", palette[4], palette[5]),
            Row(L("Restaurar padrões", "Restore defaults"), L("Restaura animações, cores e brilho do rosto.", "Reset face animations, colors and glow."),
                Action(L("Restaurar rosto", "Reset face"), () =>
                {
                    faceSize.Value = original.Size;
                    faceSpeed.Value = original.Speed;
                    faceExpression.Value = original.Expression;
                    sleepMinutes.Value = original.Sleep;
                    glow.Value = 70;
                    kawaii.Checked = original.Kawaii;
                    reduce.Checked = false;
                    for (var i = 0; i < palette.Length; i++) SetColor(palette[i], ColorTranslator.FromHtml(baseColors[i]));
                })));

        PageFor(SettingsSection.System, FluentIcon.Terminal, L("Sistema e terminal", "System and terminal"),
            L("Escolha as ferramentas usadas pelo agente nos seus workspaces.", "Choose the tools the agent uses in your workspaces."), "ferramentas git powershell wsl ubuntu chamadas terminal workspace",
            Row("Git", L("Selecione o executável do Git.", "Select the Git executable."), Field(git),
                Action(L("Escolher…", "Browse…"), () => Browse(git, "git.exe|git.exe"))),
            Row("Terminal", L("Use PowerShell ou uma distribuição WSL detectada.", "Use PowerShell or a detected WSL distribution."), wsl,
                Action(L("Detectar WSL", "Detect WSL"), () => _ = DetectAsync())),
            Row(L("Limite de chamadas por tarefa", "Model calls per task"),
                L("Número máximo de chamadas do agente ao modelo.", "Maximum number of agent calls to the model."), calls));

        report.WithColors(() => Theme.Control);
        report.ScrollBars = RichTextBoxScrollBars.None;
        PageFor(SettingsSection.Diagnostics, FluentIcon.Diagnostics, L("Diagnóstico e suporte", "Diagnostics and support"),
            L("Consulte informações do Windows, verifique atualizações e envie feedback.", "View Windows information, check for updates and send feedback."), "diagnóstico atualizações update feedback logs suporte hardware",
            Row("Windows", L("Gere um relatório das capacidades deste computador.", "Generate a report of this computer's capabilities."),
                Action(L("Gerar diagnóstico", "Generate report"), () => Guard(() => report.Text = Diagnostics.Hardware(options, en))),
                Action(L("Verificar atualizações", "Check updates"), CheckForUpdates),
                Action("Feedback", () => Guard(() => MainWindow.OpenLink(new Uri(Settings.OfficialRepo + "/issues/new?labels=platform%3Awindows"))))),
            Row(L("Relatório", "Report"), "", report));

        AddGroup(L("Perfil", "Profile"), SettingsSection.Profile);
        AddGroup(L("Aplicativo", "Application"), SettingsSection.General, SettingsSection.Models,
            SettingsSection.Providers, SettingsSection.Downloads, SettingsSection.Appearance);
        AddGroup(L("Ferramentas", "Tools"), SettingsSection.System);
        AddGroup(L("Suporte", "Support"), SettingsSection.Diagnostics);

        title.Font = SettingsStyle.Title;
        title.WithColors(foreground: () => SettingsStyle.Heading);
        subtitle.Font = SettingsStyle.Body;
        content.Controls.AddRange([title, subtitle]);
        viewport.Attach(content);
        search.PlaceholderText = L("Pesquisar configurações", "Search settings");
        search.AccessibleName = search.PlaceholderText;
        search.TextChanged += (_, _) => { categoryViewport.ScrollTo(0); ArrangeCategories(); };
        search.KeyDown += (_, e) =>
        {
            if (e.KeyCode != Keys.Enter) return;
            var match = pages.Values.FirstOrDefault(page => Matches(page));
            if (match is not null) match.Link.PerformClick();
            e.SuppressKeyPress = true;
        };
        searchSurface = SettingsRows.Field(search, 9);
        search.Font = SettingsStyle.Body;
        navigationTitle.Text = L("Configurações", "Settings");
        navigationTitle.Font = SettingsStyle.NavigationTitle;
        navigationTitle.WithColors(foreground: () => SettingsStyle.Heading);
        navigationTitle.BackColor = Color.Transparent;
        var searchIcon = Theme.IconButton(L("Pesquisar configurações", "Search settings"), FluentIcon.Find, FocusSearch);
        searchIcon.TabStop = false;
        searchIcon.MinimumSize = Size.Empty;
        searchIcon.WithColors(foreground: () => Theme.Muted);
        searchSurface.Controls.Add(searchIcon);
        searchSurface.Resize += (_, _) =>
        {
            var left = Ui(32);
            searchIcon.SetBounds(Ui(3), Ui(3), Ui(26), Math.Max(1, searchSurface.Height - Ui(6)));
            search.SetBounds(left, Math.Max(0, (searchSurface.Height - search.PreferredHeight) / 2),
                Math.Max(0, searchSurface.Width - left - Ui(8)), search.PreferredHeight);
        };
        navigationHeader.Controls.AddRange([navigationTitle, searchSurface]);
        categoryViewport.Attach(categoryList);
        categoryList.Controls.Add(noResults);
        Navigation.Controls.Add(categoryViewport);
        Navigation.Controls.Add(navigationHeader);
        navigationHeader.Resize += (_, _) =>
        {
            navigationTitle.Location = new Point(Ui(13), Ui(17));
            searchSurface.SetBounds(Ui(12), Ui(48), Math.Max(0, navigationHeader.Width - Ui(24)), Ui(36));
        };
        Navigation.Resize += (_, _) => { navigationHeader.Height = Ui(88); ArrangeCategories(); };
        categoryViewport.Resize += (_, _) => ArrangeCategories();

        var save = Theme.Button(L("Salvar", "Save"), Save, true, FluentIcon.Save);
        var back = Action(L("Voltar ao chat", "Back to chat"), RequestClose);
        save.Font = SettingsStyle.Body;
        save.AutoSize = back.AutoSize = false;
        status.Font = SettingsStyle.Small;
        status.AutoEllipsis = true;
        status.AutoSize = false;
        footer.Controls.AddRange([save, back, status]);
        footer.Paint += (_, e) =>
        {
            using var stroke = new Pen(SettingsStyle.Divider);
            e.Graphics.DrawLine(stroke, 0, 0, footer.Width, 0);
        };
        footer.Resize += (_, _) =>
        {
            var margin = Ui(compactLayout ? 16 : 24);
            var saveWidth = SettingsStyle.ButtonWidth(save);
            var backWidth = SettingsStyle.ButtonWidth(back);
            save.SetBounds(Math.Max(margin, footer.Width - margin - saveWidth), Ui(10), saveWidth, Ui(36));
            back.SetBounds(Math.Max(margin, save.Left - Ui(8) - backWidth), Ui(10), backWidth, Ui(36));
            var separate = footer.Width < Ui(590);
            status.SetBounds(margin, separate ? Ui(48) : Ui(12),
                Math.Max(0, separate ? footer.Width - 2 * margin : back.Left - margin - Ui(8)), Ui(26));
        };
        categories = Theme.Button(L("Categorias", "Categories"), () => { }, icon: FluentIcon.Pane);
        categories.Font = SettingsStyle.Body;
        categories.FormField = true;
        categories.AutoSize = false;
        categories.Click += (_, _) => CategoriesRequested?.Invoke(categories);
        compactHeader.Controls.Add(categories);
        compactHeader.Visible = false;
        Controls.Add(viewport);
        Controls.Add(footer);
        Controls.Add(compactHeader);
        viewport.Resize += (_, _) => ArrangeContent();
        Resize += (_, _) => ArrangeFrame();
        DpiChangedAfterParent += (_, _) => ArrangeFrame();
        status.TextChanged += (_, _) => ArrangeFrame();
        ArrangeFrame();
        SelectSection(initialSection);
    }

    private int Ui(int value) => LogicalToDeviceUnits(value);
    public void SetCompact(bool compact)
    {
        if (compactLayout == compact) return;
        compactLayout = compact;
        compactHeader.Height = Ui(46);
        compactHeader.Visible = compact;
        ArrangeFrame();
    }
    private void ArrangeFrame()
    {
        var inset = compactLayout ? 0 : Math.Max(0, (Width - Ui(896)) / 2);
        viewport.Padding = new Padding(inset, 0, inset, 0);
        footer.Height = Ui(Width < Ui(590) && status.Text.Length > 0 ? 80 : compactLayout ? 52 : 60);
        categories.SetBounds(Ui(16), Ui(7), SettingsStyle.ButtonWidth(categories), Ui(36));
        ArrangeContent();
    }

    private string L(string pt, string english) => en ? english : pt;
    private static RoundedSurface Field(TextBox field)
    {
        field.Font = SettingsStyle.Body;
        return SettingsRows.Field(field);
    }

    private void ApplySettingsMotion(bool reduced)
    {
        viewport.ReducedMotion = categoryViewport.ReducedMotion = !SettingsStyle.AllowsMotion(reduced);
        reduce.ReducedMotion = showTools.ReducedMotion = vulkan.ReducedMotion = kawaii.ReducedMotion = reduced;
    }
    private static SettingsRows Row(string caption, string detail, params Control[] fields) => new(caption, detail, fields);

    private static FluentButton Action(string text, Action click)
    {
        var button = Theme.Button(text, click);
        button.Tone = ButtonTone.Surface;
        button.Font = SettingsStyle.Body;
        button.FormField = true;
        return button;
    }

    private void SelectProvider(string address, string model)
    {
        backend.SelectedIndex = 1;
        endpoint.Text = address;
        modelId.Text = model;
    }

    private void PageFor(SettingsSection id, FluentIcon icon, string caption, string detail, string keywords, params SettingsRows[] rows)
    {
        var button = Theme.Button(caption, () => { SelectSection(id); CategorySelected?.Invoke(); }, icon: icon);
        button.AutoSize = false;
        button.Font = SettingsStyle.Body;
        button.TextAlign = ContentAlignment.MiddleLeft;
        button.AccessibleName = caption;
        button.GotFocus += (_, _) => categoryViewport.Reveal(button);
        categoryList.Controls.Add(button);
        pages.Add(id, new Page(button, detail, keywords, rows));
        foreach (var row in rows)
        {
            row.Visible = false;
            content.Controls.Add(row);
            foreach (Control control in row.Controls) RevealOnFocus(control, row);
        }
    }

    private void RevealOnFocus(Control control, Control row)
    {
        control.GotFocus += (_, _) => viewport.Reveal(row);
        foreach (Control child in control.Controls) RevealOnFocus(child, row);
    }

    private void AddGroup(string name, params SettingsSection[] sections)
    {
        var label = Theme.Label(name, true);
        label.Font = SettingsStyle.Small;
        label.BackColor = Color.Transparent;
        categoryList.Controls.Add(label);
        groups.Add((label, sections));
    }

    private bool Matches(Page page)
    {
        var compare = CultureInfo.CurrentCulture.CompareInfo;
        return compare.IndexOf(page.Link.Text + " " + page.Detail + " " + page.Keywords, search.Text.Trim(),
            CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace) >= 0;
    }

    private void ArrangeCategories()
    {
        var y = 0;
        foreach (var (label, items) in groups)
        {
            var matches = items.Where(item => Matches(pages[item])).ToArray();
            label.Visible = matches.Length > 0;
            if (matches.Length > 0)
            {
                label.Location = new Point(Ui(14), y + Ui(8));
                y += Ui(29);
            }
            foreach (var id in items)
            {
                var button = pages[id].Link;
                var show = matches.Contains(id);
                button.Visible = show;
                if (!show) continue;
                button.SetBounds(Ui(7), y, Math.Max(1, categoryViewport.ViewWidth - Ui(12)), Ui(38));
                y += Ui(38);
            }
            if (matches.Length > 0) y += Ui(8);
        }
        noResults.Text = L("Nenhuma categoria", "No matching category");
        noResults.Visible = y == 0;
        noResults.Location = new Point(Ui(14), Ui(10));
        categoryViewport.SetExtent(Math.Max(y + Ui(12), Ui(42)));
    }

    public void SelectSection(SettingsSection selected)
    {
        if (sectionSelected && section == selected)
        {
            viewport.ScrollTo(0);
            return;
        }
        var previous = sectionSelected ? pages[section] : null;
        var next = pages[selected];
        section = selected;
        sectionSelected = true;
        content.SuspendLayout();
        try
        {
            if (previous is not null)
            {
                previous.Link.Selected = false;
                previous.Link.AccessibleDescription = null;
            }
            next.Link.Selected = true;
            next.Link.AccessibleDescription = L("Categoria selecionada", "Selected category");
            title.Text = next.Link.Text;
            subtitle.Text = next.Detail;
            viewport.ScrollTo(0);
            ArrangeContent();
            foreach (var row in next.Rows) row.Show();
            if (previous is not null)
                foreach (var row in previous.Rows) row.Hide();
        }
        finally { content.ResumeLayout(true); }
    }

    private void ArrangeContent()
    {
        if (arranging || !sectionSelected) return;
        arranging = true;
        try
        {
            var gutter = Ui(compactLayout ? 16 : 24);
            var width = Math.Min(Ui(896) - gutter * 2, Math.Max(1, viewport.ViewWidth - gutter * 2));
            var x = Math.Max(Ui(10), (viewport.ViewWidth - width) / 2);
            title.MaximumSize = subtitle.MaximumSize = new Size(width, 0);
            title.Location = new Point(x, Ui(compactLayout ? 14 : 22));
            subtitle.Location = new Point(x, title.Bottom + Ui(5));
            var y = subtitle.Bottom + Ui(16);
            foreach (var row in pages[section].Rows)
            {
                row.WithColors(() => Theme.Canvas);
                row.SetBounds(x, y, width, row.Arrange(width));
                y = row.Bottom;
            }
            viewport.SetExtent(y + Ui(24));
        }
        finally { arranging = false; }
    }

    public void FocusSearch() => search.Focus();
    public void FocusHeading() => title.Focus();
    public void CheckForUpdates() => _ = CheckUpdatesAsync();

    private sealed class SettingsHeading : Label
    {
        public SettingsHeading()
        {
            AutoSize = true;
            TabStop = false;
            AccessibleRole = AccessibleRole.StaticText;
            SetStyle(ControlStyles.Selectable, true);
        }
    }

    public void RequestClose()
    {
        if (active is null) CloseRequested?.Invoke();
        else
        {
            closeRequested = true;
            active.Cancel();
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            Navigation.Dispose();
        }
        base.Dispose(disposing);
    }

    private SettingsSwatch ColorButton(string color, string original)
    {
        if (color is not { Length: 7 } || color[0] != '#' || !color.Skip(1).All(Uri.IsHexDigit))
            color = original;
        var button = new SettingsSwatch { AccessibleDescription = L("Selecionar cor", "Choose color") };
        SetColor(button, ColorTranslator.FromHtml(color));
        button.Click += (_, _) =>
        {
            using var picker = new ColorDialog { Color = button.BackColor, FullOpen = true };
            if (picker.ShowDialog(this) == DialogResult.OK) SetColor(button, picker.Color);
        };
        return button;
    }

    private static void SetColor(SettingsSwatch button, Color color)
    {
        button.BackColor = color;
        button.Text = $"#{color.R:X2}{color.G:X2}{color.B:X2}";
        button.AccessibleName = $"{button.AccessibleDescription} · {button.Text}";
        button.Invalidate();
    }

#if DEBUG
    internal string CheckAppearanceAlignment()
    {
        var fields = new Control[] { reduce, glow, faceSize, faceSpeed, faceExpression, sleepMinutes, kawaii,
            palette[1], palette[3], palette[5] };
        var axes = fields.Select(field => field.Right).Distinct().ToArray();
        var height = pages[SettingsSection.Appearance].Rows.Min(row => row.Height);
        if (axes.Length != 1 || height < Ui(58))
            throw new InvalidOperationException("Eixo direito comum ou altura mínima de 58 DIP ausentes.");
        return $"Aparência · eixo dos controles {axes[0]} px · menor linha {height} px.";
    }

    internal bool FocusAppearanceStepper() =>
        glow.SelectNextControl(null, true, true, true, false) && glow.ContainsFocus;

    internal bool RevealAppearancePalette()
    {
        if (!palette[^1].Focus()) return false;
        var bottom = viewport.PointToClient(palette[^1].PointToScreen(new Point(0, palette[^1].Height))).Y;
        return viewport.Offset > 0 && bottom <= viewport.ViewHeight;
    }

    internal bool CheckSearch()
    {
        search.Text = "diagnostico";
        var found = pages.Count(entry => Matches(entry.Value)) == 1 && Matches(pages[SettingsSection.Diagnostics]);
        search.Clear();
        return found;
    }

    internal bool CheckSettingsPersistence()
    {
        var path = Path.Combine(Settings.StatePath, "settings.json");
        var previous = File.ReadAllBytes(path);
        var address = new Uri($"https://{Guid.NewGuid():N}.invalid/v1/");
        var sample = Guid.NewGuid().ToString("N");
        try
        {
            SelectProvider(address.AbsoluteUri, "v5-smoke-middle");
            gguf.Text = "v5-smoke-middle.gguf";
            profile.SelectedIndex = (editing + 1) % models.Length;
            modelId.Text = "v5-smoke-other";
            profile.SelectedIndex = (editing + models.Length - 1) % models.Length;
            if (modelId.Text != "v5-smoke-middle" || gguf.Text != "v5-smoke-middle.gguf" || !key.UseSystemPasswordChar)
                return false;
            alias.Text = "NIX V5 Teste";
            key.Text = sample;
            Save();
            var persisted = Settings.Load();
            return persisted.Alias == "NIX V5 Teste" && persisted.Backend == "API" &&
                persisted.OnlineModels[editing] == "v5-smoke-middle" &&
                persisted.OnlineModels[(editing + 1) % models.Length] == "v5-smoke-other" &&
                persisted.Models[editing] == "v5-smoke-middle.gguf" &&
                persisted.Endpoint == address.AbsoluteUri &&
                !File.ReadAllText(path).Contains(sample, StringComparison.Ordinal) && WindowsCredentials.Read(address) == sample;
        }
        finally
        {
            try { WindowsCredentials.Delete(address); }
            finally { File.WriteAllBytes(path, previous); }
        }
    }
#endif

    private void ReadProfile()
    {
        models[editing] = gguf.Text.Trim();
        online[editing] = modelId.Text.Trim();
    }
    private void UpdateProfile() { gguf.Text = models[editing]; modelId.Text = online[editing]; }

    private void Browse(TextBox field, string filter)
    {
        using var picker = new OpenFileDialog { Filter = filter, CheckFileExists = true };
        if (picker.ShowDialog(this) == DialogResult.OK) field.Text = picker.FileName;
    }

    private Uri Endpoint() => ChatApi.Validate(new Uri(endpoint.Text.Trim(), UriKind.Absolute));

    private void Save() => Guard(() =>
    {
        if (active is not null || closeRequested) return;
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
        key.Clear();
        Saved?.Invoke();
        CloseRequested?.Invoke();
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
        var store = StoreRuntime.Detect("NIX Code", Settings.StatePath);
        if (!store.AllowRuntimeExecutableDownload)
        {
            var bundled = store.PreferredBundledRuntime(vulkan.Checked)
                ?? throw new IOException(L("Runtime local embutido não encontrado no pacote.", "Bundled local runtime not found in package."));
            runtime.Text = bundled;
            status.Text = L("Runtime local embutido da Microsoft Store selecionado.", "Microsoft Store bundled local runtime selected.");
            return;
        }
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
        var store = StoreRuntime.Detect("NIX Code", Settings.StatePath);
        if (store.UpdatesManagedByStore)
        {
            status.Text = L("Atualizações gerenciadas automaticamente pela Microsoft Store.",
                "Updates are managed automatically by the Microsoft Store.");
            return;
        }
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
            if (MessageBox.Show(this, L($"NIX Amber {version} disponível. Abrir a release oficial?",
                $"NIX Amber {version} is available. Open its official release?"), "NIX Amber",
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
            "NIX Amber", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
        File.Delete(file);
        for (var i = 0; i < models.Length; i++)
            if (string.Equals(models[i], file, StringComparison.OrdinalIgnoreCase)) models[i] = "";
        if (string.Equals(gguf.Text, file, StringComparison.OrdinalIgnoreCase)) gguf.Clear();
    });

    private async Task RunAsync(Func<CancellationToken, IProgress<int>, Task> run)
    {
        if (active is not null || closeRequested) return;
        using var task = new CancellationTokenSource(TimeSpan.FromMinutes(60));
        active = task;
        try
        {
            await run(task.Token, new Progress<int>(percent =>
            {
                if (!IsDisposed && ReferenceEquals(active, task)) status.Text = $"{percent}%";
            }));
        }
        catch (OperationCanceledException) { status.Text = L("Operação interrompida.", "Operation stopped."); }
        catch (Exception ex) { status.Text = ex.Message; }
        finally
        {
            active = null;
            if (closeRequested) BeginInvoke(() => CloseRequested?.Invoke());
        }
    }

    private void Guard(Action work)
    {
        try { work(); }
        catch (Exception ex) { status.Text = ex.Message; }
    }
}
