using System.Diagnostics;

namespace NixCode;

internal sealed partial class MainWindow : Form, IMessageFilter
{
    private readonly Settings options;
    private readonly bool en;
    private readonly Face face = new();
    private readonly AmberToolTabs tabs;
    private readonly ListBox files = new ListBox
    {
        Dock = DockStyle.Fill, BorderStyle = BorderStyle.None,
        IntegralHeight = false, Font = Theme.Code, HorizontalScrollbar = true
    }.WithColors(() => Theme.Panel, () => Theme.Ink);
    private readonly ConversationSurface conversationView = new();
    private readonly RichTextBox terminal = Theme.TextPanel(true);
    private readonly RichTextBox activity = Theme.TextPanel();
    private readonly RichTextBox changes = Theme.TextPanel(true);
    private readonly TextBox pathFilter = Theme.Field();
    private readonly RichTextBox taskInput = new RichTextBox
    {
        DetectUrls = false, WordWrap = true
    }.WithColors(foreground: () => Theme.Ink);
    private readonly TextBox commandInput = Theme.Field();
    private readonly Label workspaceLabel = Theme.Label("", true);
    private readonly Label stateLabel = Theme.Label("");
    private readonly ComboBox permission;
    private readonly ComboBox profiles;
    private readonly FluentButton stop;
    private readonly List<Control> idleControls = [];
    private readonly Dictionary<Panel, (SourceFile Source, CodeEditor Editor)> editors = [];
    private IReadOnlyList<string> fileIndex = [];
    private List<Message> conversation = [];
    private Workspace? workspace;
    private MemoryStore? memory;
    private CancellationTokenSource? job;
    private LlamaHost? host;
    private IIntelligence? engine;
    private string? engineId;
    private bool closing;
    private int settingsReturnOffset;

    public MainWindow(Settings options, string? launchWorkspace)
    {
        this.options = options;
        en = options.Language == "en";
        tabs = new AmberToolTabs(en);
        Text = "NIX Amber";
        Font = Theme.Sans;
        this.WithColors(() => Theme.Panel, () => Theme.Ink);
        ResizeRedraw = true;
        SetStyle(ControlStyles.AllPaintingInWmPaint, true);
        ClientSize = new(1350, 820);
        MinimumSize = new(420, 350);
        StartPosition = FormStartPosition.CenterScreen;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);

        permission = Theme.Combo(L("Somente leitura", "Read-only"), L("Assistido", "Assisted"),
            L("Autônomo no workspace", "Workspace autonomy"), L("Avançado", "Advanced"));
        permission.Width = 195;
        permission.SelectedIndex = 1;
        profiles = Theme.Combo(L("Baixa", "Low"), L("Média", "Medium"), L("Alta", "High"));
        profiles.Width = 84;
        profiles.SelectedIndex = options.Profile;
        profiles.SelectedIndexChanged += (_, _) =>
        {
            if (options.Profile == profiles.SelectedIndex) return;
            options.Profile = profiles.SelectedIndex;
            options.Save();
            PopulateStatus();
        };
        stop = Theme.IconButton(L("Interromper", "Stop"), FluentIcon.Stop, () => job?.Cancel(), true);
        stop.Enabled = false;
        idleControls.AddRange([permission, profiles]);

        BuildLayout();
        FormClosing += OnClosingWindow;
        paletteTimer.Tick += (_, _) => AnimateModePalette();
        Disposed += (_, _) => paletteTimer.Dispose();
        Disposed += (_, _) => Gradients.Dispose();
        Load += (_, _) =>
        {
            FitInitialWindow();
            RefreshWindowMaterial();
            ApplyPaneWidths();
            Guard(() =>
            {
                if (launchWorkspace is not null && Directory.Exists(launchWorkspace)) OpenProject(launchWorkspace);
                else if (options.LastChat is { Archived: false } last && (last.Workspace is null || Directory.Exists(last.Workspace)))
                    OpenChat(ResolveChatEntry(last));
                else if (options.LastWorkspace is { } path && Directory.Exists(path)) OpenProject(path);
                else NewChat();
            });
        };
        Shown += (_, _) =>
        {
            taskInput.Focus();
            _ = face.StartAsync(en);
        };
        Activated += (_, _) => face.SetForeground(WindowState != FormWindowState.Minimized);
        Deactivate += (_, _) => CloseNavigationOverlay(false);
        Resize += (_, _) =>
        {
            var visible = WindowState != FormWindowState.Minimized;
            face.SetForeground(visible);
            if (visible && !changingFullScreen && !applyingNativeWindowState) ApplyPaneWidths();
        };
        PopulateStatus();
        SetState(new(Stage.Idle, L("Pronto", "Ready")));
    }

    private void FitInitialWindow()
    {
        var workArea = Screen.FromControl(this).WorkingArea;
        var width = Math.Min(Width, workArea.Width);
        var height = Math.Min(Height, workArea.Height);
        if (workArea.Contains(Bounds)) return;
        Bounds = new Rectangle(workArea.Left + (workArea.Width - width) / 2,
            workArea.Top + (workArea.Height - height) / 2, width, height);
    }

    private string L(string pt, string english) => en ? english : pt;

    private FluentButton IdleButton(string title, Action action, bool accent = false, FluentIcon icon = FluentIcon.None)
    {
        var button = Theme.Button(title, () => Guard(action), accent, icon);
        idleControls.Add(button);
        return button;
    }

    private Control MakeExplorer()
    {
        var panel = new Panel { Dock = DockStyle.Fill };
        pathFilter.PlaceholderText = L("Filtrar arquivos…", "Filter files…");
        pathFilter.TextChanged += (_, _) => ShowFiles();
        files.DoubleClick += (_, _) => Guard(OpenSelected);
        files.KeyDown += (_, e) => { if (e.KeyCode == Keys.Enter) Guard(OpenSelected); };
        var title = Theme.Label(L("PROJETO", "PROJECT"));
        title.WithColors(foreground: () => Theme.Gold);
        var search = SettingsRows.Field(pathFilter);
        search.Size = new Size(Ui(216), Ui(32));
        var filterRow = Theme.Row(search);
        filterRow.Resize += (_, _) =>
            search.Width = Math.Max(1, Math.Min(Ui(216), filterRow.ClientSize.Width - filterRow.Padding.Horizontal - search.Margin.Horizontal));
        Theme.Place(panel, files, Theme.Row(title), filterRow,
            Theme.Row(IdleButton(L("Atualizar", "Refresh"), RefreshFiles),
                IdleButton("Git", () => _ = UserGitAsync("status"))));
        return ToolViewport(panel, 155, filterRow, files);
    }

    private static Panel MakeTab(string title, Control content)
    {
        var tab = new AmberContentPanel { Text = title };
        tab.Controls.Add(content);
        return tab;
    }

    private Control MakeTerminal()
    {
        var panel = new Panel { Dock = DockStyle.Fill };
        commandInput.PlaceholderText = L("Comando a confirmar no workspace…", "Command to approve for this workspace…");
        commandInput.MaxLength = 4096;
        commandInput.KeyDown += (_, e) =>
        {
            if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; _ = ManualShellAsync(); }
        };
        var command = SettingsRows.Field(commandInput);
        command.Size = new Size(Ui(250), Ui(32));
        var commandRow = Theme.Row(Theme.Label("TERMINAL", true), command,
            IdleButton(L("Executar…", "Run…"), () => _ = ManualShellAsync()),
            Theme.Button(L("Limpar", "Clear"), terminal.Clear));
        commandRow.WrapContents = true;
        commandRow.Resize += (_, _) =>
            command.Width = Math.Max(1, Math.Min(Ui(250), commandRow.ClientSize.Width - commandRow.Padding.Horizontal - command.Margin.Horizontal));
        Theme.Place(panel, terminal, commandRow);
        return ToolViewport(panel, 150, commandRow, terminal);
    }

    private Control ToolViewport(Panel content, int minimumHeight, Control inputRow, Control output)
    {
        var viewport = new ScrollViewport { UseAmberContent = true, ReducedMotion = options.ReducedMotion };
        content.Dock = DockStyle.None;
        viewport.Attach(content);
        viewport.SizeChanged += (_, _) => viewport.SetExtent(Math.Max(Ui(minimumHeight), viewport.ViewHeight));
        inputRow.Enter += (_, _) => viewport.Reveal(inputRow);
        output.Enter += (_, _) => viewport.Reveal(output);
        viewport.SetExtent(Ui(minimumHeight));
        return viewport;
    }

    private void PickWorkspace()
    {
        if (SelectWorkspace() is { } path) OpenProject(path);
    }

    private string? SelectWorkspace()
    {
        using var dialog = new FolderBrowserDialog { Description = L("Pasta do projeto a autorizar", "Project folder to authorize") };
        return dialog.ShowDialog(this) == DialogResult.OK ? dialog.SelectedPath : null;
    }

    private void PopulateStatus()
    {
        UpdateModeSelector();
        workspaceLabel.Text = workspace is null ? L("Conversa local", "Local conversation") :
            L("Workspace  ·  ", "Workspace  ·  ") + Path.GetFileName(workspace.Root);
        workspaceLabel.MaximumSize = new Size(280, 24);
        workspaceLabel.AutoEllipsis = true;
        title.Text = conversation.Count == 0 && workspace is null ? L("Conversa local", "Local conversation") : activeChat?.Title ?? "NIX Amber";
        var model = ModelAt(options.Profile);
        modelPicker.Text = L("Inteligência", "Intelligence");
        modelPicker.AccessibleName = L("Selecionar inteligência e modelo", "Select intelligence and model");
        if (model.Length > 0) Theme.Describe(modelPicker, model);
        account.Text = string.IsNullOrWhiteSpace(options.Alias) ? "NIX" : options.Alias;
        account.Subtitle = string.IsNullOrWhiteSpace(options.Alias) ? "" : L("Perfil local", "Local profile");
        account.AccessibleName = L("Menu do perfil local", "Local profile menu") + " · " + account.Text;
        pinChat.Text = activeChat?.Pinned == true ? L("Desafixar", "Unpin") : L("Fixar", "Pin");
        pinChat.Enabled = job is null && conversation.Count > 0;
        Theme.ReducedMotion = options.ReducedMotion;
        face.Configure(options.Appearance, options.ReducedMotion, options.Glow);
        conversationView.SetReducedMotion(options.ReducedMotion);
        chatViewport.ReducedMotion = options.ReducedMotion;
    }

    private string ModelAt(int index) => options.Backend == "GGUF"
        ? Path.GetFileNameWithoutExtension(options.Models[index]) ?? "" : options.OnlineModels[index] ?? "";

    private void RefreshFiles()
    {
        fileIndex = workspace?.List() ?? [];
        ShowFiles();
    }

    private void ShowFiles()
    {
        files.BeginUpdate();
        files.Items.Clear();
        files.Items.AddRange(fileIndex.Where(path => path.Contains(pathFilter.Text, StringComparison.OrdinalIgnoreCase))
            .Cast<object>().ToArray());
        files.EndUpdate();
    }

    private void OpenSelected()
    {
        if (workspace is null || files.SelectedItem is not string path) return;
        var existing = editors.FirstOrDefault(tab => tab.Value.Source.Path == path);
        if (existing.Key is not null) { tabs.SelectPage(existing.Key); return; }
        var source = workspace.Read(path);
        var editor = new CodeEditor(source.Text);
        var page = MakeTab(Path.GetFileName(path), editor);
        editors[page] = (source, editor);
        tabs.AddPage(page);
        tabs.SelectPage(page);
        editor.Box.KeyDown += (_, e) =>
        {
            if (e.Control && e.KeyCode == Keys.S) { e.SuppressKeyPress = true; _ = SaveSelectedAsync(); }
            if (e.Control && e.KeyCode == Keys.F) { e.SuppressKeyPress = true; FindInEditor(); }
        };
        editor.Highlight();
        editor.Box.Modified = false;
    }

    private void CloseEditor()
    {
        if (tabs.SelectedPage is not { } page || !editors.TryGetValue(page, out var data)) return;
        if (data.Editor.Box.Modified && MessageBox.Show(this,
            L("Descartar sua edição pendente?", "Discard your unsaved changes?"), "NIX Amber",
            MessageBoxButtons.YesNo) != DialogResult.Yes) return;
        editors.Remove(page);
        tabs.RemovePage(page);
        page.Dispose();
    }

    private void FindInEditor()
    {
        if (tabs.SelectedPage is not { } page || !editors.TryGetValue(page, out var data)) return;
        using var dialog = new Form { Text = L("Buscar no arquivo", "Find in file"), ClientSize = new(430, 50),
            StartPosition = FormStartPosition.CenterParent, FormBorderStyle = FormBorderStyle.FixedDialog, BackColor = Theme.Panel };
        var field = Theme.Field();
        field.Width = 240;
        var find = Theme.Button(L("Próximo", "Next"), () =>
        {
            if (field.Text.Length == 0) return;
            var editor = data.Editor.Box;
            var index = editor.Text.IndexOf(field.Text, editor.SelectionStart + editor.SelectionLength,
                StringComparison.OrdinalIgnoreCase);
            if (index < 0) index = editor.Text.IndexOf(field.Text, StringComparison.OrdinalIgnoreCase);
            if (index >= 0) { editor.Select(index, field.Text.Length); editor.ScrollToCaret(); }
        }, true);
        dialog.Controls.Add(Theme.Row(field, find));
        dialog.AcceptButton = find;
        dialog.ShowDialog(this);
    }

    private async Task SaveSelectedAsync()
    {
        if (job is not null || workspace is null || memory is null || tabs.SelectedPage is not { } page ||
            !editors.TryGetValue(page, out var data)) return;
        await WorkAsync(async ct =>
        {
            using var session = memory.Lock();
            var saved = await workspace.SaveAsync(data.Source.Path, data.Source.Hash,
                Workspace.Normalize(data.Editor.Box.Text, data.Source.Newline), ct);
            memory.Record(saved);
            var current = workspace.Read(data.Source.Path);
            editors[page] = (current, data.Editor);
            data.Editor.Highlight();
            data.Editor.Box.Modified = false;
            RefreshChanges();
        });
    }

    private async Task UndoAsync()
    {
        if (workspace is null || memory is null) return;
        await WorkAsync(async ct =>
        {
            using var session = memory.Lock();
            if (memory.Changes().LastOrDefault() is not { } change ||
                !Confirm(new("undo", change.Path, Risk.Write), ct)) return;
            await workspace.UndoAsync(change, ct);
            memory.Forget(change);
            RefreshFiles();
            RefreshChanges();
        });
    }

    private void RefreshChanges()
    {
        if (memory?.Changes().LastOrDefault() is not { } change)
        {
            changes.Clear();
            return;
        }
        changes.Text = FileDiff.Render(change);
    }

    private void AttachFile()
    {
        if (workspace is null) return;
        using var picker = new OpenFileDialog { InitialDirectory = workspace.Root, CheckFileExists = true };
        if (picker.ShowDialog(this) != DialogResult.OK) return;
        var file = workspace.Read(Path.GetRelativePath(workspace.Root, picker.FileName));
        if (!InAiMode)
            taskInput.AppendText($"\n{L("Arquivo de referência", "Reference file")}: {file.Path}");
        else
            taskInput.AppendText($"\n{file.Path}\n" + ToolRegistry.Fit(file.Text, 2500));
    }

    private async Task StartAsync(bool resume = false)
    {
        if (job is not null) return;
        var draft = taskInput.Text;
        if (!InAiMode && workspace is null)
        {
            try
            {
                if (SelectWorkspace() is not { } path) return;
                OpenChat(Draft(path, false));
            }
            catch (Exception ex) { SetState(new(Stage.Failed, ex.Message)); return; }
            if (workspace is null) return;
            taskInput.Text = draft;
        }
        if (memory is null) return;
        Checkpoint? saved = null;
        if (resume)
        {
            try { saved = memory.Load(); }
            catch (Exception ex) { SetState(new(Stage.Failed, ex.Message)); return; }
        }
        if (resume && saved is not { Stage: Stage.Interrupted or Stage.Cancelled or Stage.Failed })
        {
            SetState(new(Stage.Idle, L("Nenhuma tarefa interrompida", "No interrupted task")));
            return;
        }
        var goal = saved?.Goal ?? taskInput.Text.Trim();
        if (goal.Length == 0) return;
        if (saved is not null && Confirm(new("resume", saved.Goal + "\n" + (saved.InFlight ?? ""), Risk.Read)) == false) return;
        var companion = InAiMode && !resume;
        await WorkAsync(async ct =>
        {
            taskInput.Clear();
            var prior = conversation.TakeLast(6).Select(message =>
                message with { Content = ToolRegistry.Fit(message.Content, 1300) }).ToList();
            BeginExchange(goal);
            var chosen = await ChooseEngineAsync(ct);
            if (chosen is null)
            {
                EndExchange(L("A operação foi recusada.", "The operation was declined."));
                return;
            }
            if (companion)
            {
                using var session = memory.Lock();
                SetState(new(Stage.Planning, L("Respondendo", "Responding")));
                prior.Add(new("user", goal));
                var streamingStarted = false;
                var buffer = new System.Text.StringBuilder();
                void Delta(string part)
                {
                    if (!streamingStarted)
                    {
                        streamingStarted = true;
                        SetState(new(Stage.Replying, L("Recebendo resposta", "Receiving reply")));
                    }
                    buffer.Append(part);
                    conversationView.Stream(ToolRegistry.Fit(buffer.ToString(), 6000));
                }
                var reply = chosen is IStreamingIntelligence stream
                    ? await stream.AskStreamingAsync(Agent.CompanionPrompt, prior, Delta, ct)
                    : await chosen.AskAsync(Agent.CompanionPrompt, prior, ct);
                EndExchange(ToolRegistry.Fit(reply.Text, 6000));
                SetState(new(Stage.Completed, L("Resposta recebida", "Reply received")));
            }
            else
            {
                tabs.SelectedIndex = 1;
                var runner = new Agent(chosen, Registry(), memory);
                var report = await runner.RunAsync(goal, (Permission)permission.SelectedIndex, saved,
                    (ask, approvalTime) => Task.FromResult(Authorize(ask, approvalTime)), SetState, ct,
                    Math.Clamp(options.MaxCalls, 2, 30), conversationView.Stream);
                EndExchange(report.Response);
                RefreshChanges();
                RefreshFiles();
            }
        });
    }

    private void BeginExchange(string input)
    {
        RememberChat(input);
        conversation.Add(new("user", input));
        conversation = conversation.TakeLast(29).ToList();
        memory!.SaveConversation(conversation);
        conversationView.Show(conversation, L("Você", "You"));
    }

    private void EndExchange(string output)
    {
        conversation.Add(new("assistant", output));
        memory!.SaveConversation(conversation);
        conversationView.Show(conversation, L("Você", "You"));
    }

    private async Task<IIntelligence?> ChooseEngineAsync(CancellationToken ct)
    {
        if (options.Backend != "GGUF")
        {
            var endpoint = ChatApi.Validate(new Uri(options.Endpoint));
            var model = options.OnlineModels[options.Profile];
            if (string.IsNullOrWhiteSpace(model)) throw new ArgumentException(L("Selecione um modelo em Configurações.",
                "Choose a model in Settings."));
            if (!endpoint.IsLoopback && !Confirm(new("online", L(
                $"Enviar o pedido e dados relevantes do projeto e o contexto da conversa ou tarefa para {endpoint.Host}? O modelo pode consumir cota ou gerar cobrança.",
                $"Send this task and relevant workspace data and conversation or task context to {endpoint.Host}? This can use quota or incur charges."), Risk.Read))) return null;
            if (host is not null) await host.DisposeAsync();
            engine = null;
            return new ChatApi(endpoint, model, WindowsCredentials.Read(endpoint));
        }
        var gguf = options.Models[options.Profile];
        var id = options.Runtime + "|" + gguf + "|" + options.Vulkan;
        if (engine is not null && engineId == id) return engine;
        if (string.IsNullOrWhiteSpace(options.Runtime) || string.IsNullOrWhiteSpace(gguf))
            throw new ArgumentException(L("Configure o llama.cpp e o GGUF no perfil selecionado.",
                "Configure llama.cpp and a GGUF model for the selected profile."));
        SetState(new(Stage.Planning, L("Carregando modelo local", "Loading local model")));
        host ??= new LlamaHost();
        engine = null;
        using var timing = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timing.CancelAfter(TimeSpan.FromSeconds(100));
        var started = await host.StartAsync(options.Runtime, gguf, options.Vulkan ? 99 : 0, timing.Token);
        engine = started.Engine;
        engineId = id;
        if (started.UsedCpuFallback) AddTerminal(L("Modelo iniciado em CPU após falha da aceleração.\n",
            "Model started on CPU after acceleration failed.\n"));
        return engine;
    }

    private ToolRegistry Registry() => new(workspace!, options.DetectGit(), options.Wsl, AddTerminal, en);

    private async Task UserGitAsync(string command)
    {
        if (workspace is null) return;
        await WorkAsync(async ct =>
        {
            if (!Confirm(new("git", "git " + command, Risk.Git), ct)) return;
            SetState(new(Stage.Executing, "Git"));
            var results = await Registry().GitAsync(command, ct);
            SetState(new(results.ExitCode == 0 ? Stage.Completed : Stage.Failed, $"Git · {results.ExitCode}"));
            if (command == "diff")
            {
                changes.Text = results.Stdout + results.Stderr;
                tabs.SelectedIndex = 2;
            }
            else AddTerminal(results.Stdout + results.Stderr + $"\nGit · {results.ExitCode}\n");
        });
    }

    private async Task ManualShellAsync()
    {
        if (workspace is null || string.IsNullOrWhiteSpace(commandInput.Text)) return;
        var command = commandInput.Text;
        await WorkAsync(async ct =>
        {
            ProcessRunner.Shell(workspace.Root, command, options.Wsl);
            if (!Confirm(new("shell", command, Risk.Shell), ct)) return;
            tabs.SelectedIndex = 3;
            SetToolsVisible(true);
            SetState(new(Stage.Executing, options.Wsl ?? "PowerShell"));
            var result = await Registry().ShellAsync(command, ct);
            SetState(new(result.Success ? Stage.Completed : Stage.Failed, L("Comando encerrado", "Command finished")));
            RefreshFiles();
        });
    }

    private bool Authorize(Approval approval, CancellationToken ct)
    {
#if DEBUG
        if (visualAuthorizer is not null) return visualAuthorizer(approval);
#endif
        return Confirm(approval, ct);
    }

    private bool Confirm(Approval approval, CancellationToken ct = default)
    {
        SetState(new(Stage.Approval, L("Aguardando sua decisão", "Waiting for your decision")));
        using var dialog = new Form
        {
            Text = L("Revisar operação", "Review action") + " · " + approval.Tool,
            BackColor = Theme.Panel, ForeColor = Theme.Ink, Font = Theme.Sans,
            StartPosition = FormStartPosition.CenterParent, ClientSize = new(640, 360),
            MinimizeBox = false, MaximizeBox = false
        };
        var description = Theme.TextPanel(true);
        description.WordWrap = true;
        description.Text = workspace?.Root + "\n\n" + approval.Detail +
            (approval.Risk is Risk.Shell or Risk.Git ? "\n\n" + L("O comando roda com sua conta e pode acessar arquivos e rede fora do workspace.",
                "This command runs as your account and can access files and networks outside the workspace.") : "");
        var cancel = Theme.Button(L("Recusar", "Deny"), () => dialog.DialogResult = DialogResult.Cancel);
        var accept = Theme.Button(approval.Tool == "verify" ? L("Autorizar teste", "Allow test") :
            L("Autorizar uma vez", "Allow once"), () => dialog.DialogResult = DialogResult.OK);
        var buttons = Theme.Row(cancel, accept);
        buttons.Dock = DockStyle.Bottom;
        dialog.CancelButton = cancel;
        dialog.Controls.Add(description);
        dialog.Controls.Add(buttons);
        dialog.Shown += (_, _) => DarkTitleBar.Apply(dialog.Handle, transient: true);
        dialog.ActiveControl = cancel;
        using var expired = ct.Register(() =>
        {
            if (dialog.IsHandleCreated && !dialog.IsDisposed) dialog.BeginInvoke(dialog.Close);
        });
        var allowed = !ct.IsCancellationRequested && dialog.ShowDialog(this) == DialogResult.OK;
        if (!allowed) SetState(new(ct.IsCancellationRequested ? Stage.Cancelled : Stage.Idle,
            L("Ação recusada ou cancelada", "Action declined or cancelled")));
        return allowed;
    }

    private async Task WorkAsync(Func<CancellationToken, Task> run)
    {
        if (job is not null) return;
        using var current = new CancellationTokenSource(TimeSpan.FromMinutes(7));
        job = current;
        face.Interact();
        stop.Enabled = true;
        pinChat.Enabled = false;
        resumeTask.Enabled = false;
        foreach (var control in idleControls) control.Enabled = false;
        SetChatLinksEnabled(false);
        try { await run(current.Token); }
        catch (OperationCanceledException)
        {
            var summary = current.IsCancellationRequested ? L("Operação cancelada", "Operation cancelled") :
                L("A operação excedeu o tempo de resposta.", "The operation timed out.");
            SetState(new(current.IsCancellationRequested ? Stage.Cancelled : Stage.Failed, summary));
            if (conversation.LastOrDefault()?.Role == "user") EndExchange(summary);
        }
        catch (Exception ex)
        {
            SetState(new(Stage.Failed, ex.Message));
            if (conversation.LastOrDefault()?.Role == "user") EndExchange(ex.Message);
            else conversationView.ShowNotice(ex.Message);
        }
        finally
        {
            job = null;
            if (stop.Focused) taskInput.Focus();
            stop.Enabled = false;
            foreach (var control in idleControls) control.Enabled = true;
            SetChatLinksEnabled(true);
            pinChat.Enabled = conversation.Count > 0;
            RefreshResumeButton();
            if (closing) BeginInvoke(Close);
        }
    }

    private void RefreshResumeButton()
    {
        try { resumeTask.Enabled = memory?.Load() is { Stage: Stage.Interrupted or Stage.Cancelled or Stage.Failed }; }
        catch (Exception ex) when (ex is IOException or System.Text.Json.JsonException) { resumeTask.Enabled = false; }
    }

    private void SetState(Activity update)
    {
        if (InvokeRequired) { BeginInvoke(() => SetState(update)); return; }
        face.Present(update);
#if DEBUG
        visualObserved?.Invoke(update);
#endif
        var label = update.Stage switch
        {
            Stage.Planning => L("Analisando o projeto…", "Analyzing the project…"),
            Stage.Replying => L("Respondendo", "Replying"),
            Stage.Approval => L("Aguardando autorização", "Awaiting approval"),
            Stage.Executing => L("Executando", "Running"),
            Stage.Verifying => L("Executando testes", "Running tests"),
            Stage.Online => L("Pesquisando na internet", "Searching online"),
            Stage.Discovery => L("Solução verificada", "Solution verified"),
            Stage.Completed => L("Concluído", "Completed"),
            Stage.Failed => L("Falhou", "Failed"),
            Stage.Cancelled => L("Cancelado", "Cancelled"),
            Stage.Interrupted => L("Interrompido", "Interrupted"),
            _ => L("Pronto para criar.", "Ready to create.")
        };
        stateLabel.Text = label;
        UpdateIdleFaceControls();
        var stage = update.Stage;
        stateLabel.WithColors(foreground: () => stage switch
        {
            Stage.Failed => Theme.Error, Stage.Online => Theme.Online,
            Stage.Executing or Stage.Verifying => Theme.Execution, _ => Theme.Muted
        });
        activityHint.Text = update.Stage == Stage.Idle ? "" : ToolRegistry.Fit(update.Detail.ReplaceLineEndings(" "), 105);
        Append(activity, $"{DateTime.Now:HH:mm:ss}   {label}   {update.Detail}\n");
    }

    private void AddTerminal(string output)
    {
        if (IsDisposed || !IsHandleCreated) return;
        if (InvokeRequired) { BeginInvoke(() => AddTerminal(output)); return; }
        Append(terminal, output);
    }

    private static void Append(RichTextBox panel, string value)
    {
        if (panel.TextLength > 180_000) panel.Clear();
        panel.AppendText(value);
        panel.ScrollToCaret();
    }

    private void EditSettings() => EditSettings(SettingsSection.General);

    private void EditSettings(SettingsSection section, bool checkUpdate = false)
    {
        if (job is not null) return;
        if (settingsView is null)
        {
            CloseNavigationOverlay(false);
            settingsReturnOffset = conversationView.ScrollOffset;
            railTimer.Stop();
            collapseSettingsNavigation = false;
            focusSearchAfterOpening = false;
            var view = new SettingsView(options, en, section)
            {
                Visible = false,
                Bounds = conversationPage.ClientRectangle
            };
            settingsView = view;
            view.CloseRequested += CloseSettings;
            view.CategoriesRequested += anchor => ToggleNavigation(anchor);
            view.CategorySelected += () => { CloseNavigationOverlay(false); view.FocusHeading(); };
            view.Saved += () =>
            {
                profiles.SelectedIndex = options.Profile;
                PopulateStatus();
            };
            view.Navigation.Hide();
            ApplyInternalLayout(() =>
            {
                navigation.Controls.Add(view.Navigation);
                conversationPage.Controls.Add(view);
                readingColumn.Hide();
                threadHeader.Hide();
                toolsPane.Hide();
                chatNavigation.Hide();
                view.BringToFront();
                view.Show();
                view.Navigation.Show();
                ApplyPaneWidths();
                UpdateChatNavigation();
            });
            if (NarrowWindow) view.FocusHeading();
            else view.FocusSearch();
        }
        else settingsView.SelectSection(section);
        if (checkUpdate) settingsView.CheckForUpdates();
    }

    private void CloseSettings()
    {
        var view = settingsView;
        if (view is null) return;
        CloseNavigationOverlay(false);
        ApplyInternalLayout(() =>
        {
            settingsView = null;
            titleEditTarget = null;
            view.Hide();
            view.Navigation.Hide();
            chatNavigation.Show();
            threadHeader.Show();
            readingColumn.Show();
            toolsPane.Visible = options.ShowTools;
            ApplyPaneWidths();
            UpdateChatNavigation();
        });
        view.Dispose();
        conversationView.ScrollOffset = settingsReturnOffset;
        taskInput.Focus();
        if (closeAfterSettings)
        {
            closeAfterSettings = false;
            BeginInvoke(Close);
        }
    }

    private void Guard(Action action)
    {
        try { action(); }
        catch (Exception ex)
        {
            MessageBox.Show(this, ex.Message, "NIX Amber", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    internal static void OpenLink(Uri url) => Process.Start(new ProcessStartInfo(url.AbsoluteUri) { UseShellExecute = true });

    private async void OnClosingWindow(object? sender, FormClosingEventArgs e)
    {
        if (settingsView is { } settings)
        {
            e.Cancel = true;
            closeAfterSettings = true;
            settings.RequestClose();
            return;
        }
        if (job is not null) { e.Cancel = true; closing = true; job.Cancel(); return; }
        if (closing == false && editors.Values.Any(value => value.Editor.Box.Modified) &&
            MessageBox.Show(this, L("Sair e descartar edições manuais pendentes?", "Exit and discard unsaved edits?"),
                "NIX Amber", MessageBoxButtons.YesNo) != DialogResult.Yes) { e.Cancel = true; return; }
        if (host is null) return;
        e.Cancel = true;
        var old = host;
        host = null;
        closing = true;
        await old.DisposeAsync();
        BeginInvoke(Close);
    }
}
