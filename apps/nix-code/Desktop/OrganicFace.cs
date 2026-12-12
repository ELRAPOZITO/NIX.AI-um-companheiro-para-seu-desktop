using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace NixCode;

internal sealed record FacePreferences(int Size = 100, int Speed = 100, int Expression = 85, int Sleep = 5,
    bool Kawaii = true, string NormalStart = "#FFF8DB", string NormalEnd = "#FFF0B1",
    string OnlineStart = "#E0F6FF", string OnlineEnd = "#97D3FF",
    string ExecutionStart = "#E0FFE8", string ExecutionEnd = "#8DE8A7");

internal sealed class Face : UserControl
{
    private const string Origin = "https://nix-face.invalid";
    private static readonly JsonSerializerOptions Wire = new(JsonSerializerDefaults.Web);
    private readonly WebView2 browser = new() { Dock = DockStyle.Fill, TabStop = false };
    private readonly Label fallback = new Label
    {
        Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter,
        Font = Theme.Sans, BackColor = Color.Transparent
    }.WithColors(foreground: () => Theme.Gold);
    private object? preferences;
    private string state = "idle";
    private bool ready;
    private float aiPalette;
    private bool visibleFace = true;
#if DEBUG
    private TaskCompletionSource<JsonElement>? snapshot;
#endif
    public event Action<int>? WheelRequested;

    public Face()
    {
        Dock = DockStyle.Fill;
        AccessibleName = "NIX";
        this.WithColors(() => Theme.Canvas);
        ResizeRedraw = true;
        browser.DefaultBackgroundColor = Color.Transparent;
        browser.Visible = false;
        Controls.Add(browser);
        Controls.Add(fallback);
    }

    public async Task StartAsync(bool english)
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "organic-face");
            if (!File.Exists(Path.Combine(path, "index.html")))
                throw new IOException("Recursos faciais ausentes");
            var cache = Path.Combine(Settings.StatePath, "face-cache");
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: cache);
            if (IsDisposed) return;
            var controller = environment.CreateCoreWebView2ControllerOptions();
            controller.DefaultBackgroundColor = Color.Transparent;
            await browser.EnsureCoreWebView2Async(environment, controller);
            if (IsDisposed) return;
            var web = browser.CoreWebView2;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreHostObjectsAllowed = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.IsZoomControlEnabled = false;
            web.SetVirtualHostNameToFolderMapping("nix-face.invalid", path, CoreWebView2HostResourceAccessKind.Deny);
            web.NavigationStarting += (_, e) => e.Cancel = e.Uri != Origin + "/index.html";
            web.NewWindowRequested += (_, e) => e.Handled = true;
            web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            web.DownloadStarting += (_, e) => e.Cancel = true;
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += (_, e) =>
            {
                if (!e.Request.Uri.StartsWith(Origin + "/", StringComparison.Ordinal))
                    e.Response = environment.CreateWebResourceResponse(null, 403, "Forbidden", "");
            };
            web.WebMessageReceived += (_, e) =>
            {
                if (e.Source != Origin + "/index.html") return;
#if DEBUG
                if (snapshot is not null && e.WebMessageAsJson.StartsWith("{", StringComparison.Ordinal))
                {
                    using var reply = JsonDocument.Parse(e.WebMessageAsJson);
                    if (reply.RootElement.TryGetProperty("faceSnapshot", out var value)) snapshot.TrySetResult(value.Clone());
                    return;
                }
#endif
                if (int.TryParse(e.WebMessageAsJson, out var wheel) && wheel is >= -720 and <= 720)
                {
                    WheelRequested?.Invoke(wheel);
                    return;
                }
                if (e.WebMessageAsJson != "\"ready\"") return;
                ready = true;
                fallback.Visible = false;
                // A primeira composição do HWND transparente já deve encontrar o gradiente na posição final.
                Invalidate();
                Update();
                browser.Visible = true;
                Send(new { mode = state, prefs = preferences, visible = visibleFace, aiPalette });
            };
            web.ProcessFailed += (_, _) => ShowFailure();
            web.NavigationCompleted += (_, e) => { if (!e.IsSuccess) ShowFailure(); };
            await web.AddScriptToExecuteOnDocumentCreatedAsync(
                """
                addEventListener('wheel', event => {
                    if (event.ctrlKey || !event.deltaY) return;
                    const units = event.deltaMode === 1 ? event.deltaY * 40 : event.deltaY;
                    chrome.webview.postMessage(-Math.round(Math.max(-720, Math.min(720, units))));
                    event.preventDefault();
                }, { passive: false });
                """);
            if (IsDisposed) return;
            web.Navigate(Origin + "/index.html");
            await Task.Delay(6000);
            if (!ready && !IsDisposed) ShowFailure();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException or
            System.Runtime.InteropServices.COMException or WebView2RuntimeNotFoundException)
        {
            if (!IsDisposed) ShowFailure();
        }

        void ShowFailure()
        {
            ready = false;
            browser.Visible = false;
            fallback.Visible = true;
            fallback.BringToFront();
            fallback.Text = english ? "Install or repair Microsoft Edge WebView2 to display NIX."
                : "Instale ou repare o Microsoft Edge WebView2 para exibir o NIX.";
        }
    }

    protected override void OnPaintBackground(PaintEventArgs e) => AmberTheme.PaintContent(this, e.Graphics, e.ClipRectangle);

    protected override void OnLocationChanged(EventArgs e)
    {
        base.OnLocationChanged(e);
        Invalidate();
    }

    public void Configure(FacePreferences? settings, bool reduced, int glow)
    {
        var profile = settings ?? new FacePreferences();
        preferences = new
        {
            reduced, glow = Math.Clamp(glow, 0, 100), size = Math.Clamp(profile.Size, 75, 130),
            speed = Math.Clamp(profile.Speed, 60, 150), expression = Math.Clamp(profile.Expression, 0, 100),
            sleep = Math.Clamp(profile.Sleep, 0, 60), kawaii = profile.Kawaii,
            normalStart = ColorValue(profile.NormalStart, "#FFF8DB"), normalEnd = ColorValue(profile.NormalEnd, "#FFF0B1"),
            onlineStart = ColorValue(profile.OnlineStart, "#E0F6FF"), onlineEnd = ColorValue(profile.OnlineEnd, "#97D3FF"),
            executionStart = ColorValue(profile.ExecutionStart, "#E0FFE8"), executionEnd = ColorValue(profile.ExecutionEnd, "#8DE8A7")
        };
        Send(new { prefs = preferences });
    }

    public void Present(Activity activity)
    {
        var mode = activity.FaceState;
        if (state == mode) return;
        state = mode;
        Send(new { mode });
    }

    public void SetForeground(bool visible)
    {
        if (visibleFace == visible) return;
        visibleFace = visible;
        Send(new { visible });
    }

    public void SetModePalette(float amount)
    {
        if (aiPalette == amount) return;
        aiPalette = amount;
        Send(new { aiPalette });
    }

    public void Gesture(string gesture) => Send(new { gesture });
    public void Interact() => Send(new { interaction = true });

    private void Send(object message)
    {
        if (ready && !IsDisposed) browser.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message, Wire));
    }

#if DEBUG
    public async Task<JsonElement> SnapshotForCheckAsync(CancellationToken ct)
    {
        snapshot = new(TaskCreationOptions.RunContinuationsAsynchronously);
        try { Send(new { snapshot = true }); return await snapshot.Task.WaitAsync(ct); }
        finally { snapshot = null; }
    }

    public async Task WaitUntilReadyForCheckAsync(CancellationToken ct)
    {
        for (var retries = 0; !ready && retries < 25; retries++) await Task.Delay(180, ct);
        if (!ready) throw new IOException("A página do rosto não confirmou sua inicialização.");
    }

    public Task CaptureForCheckAsync(Stream destination) =>
        browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, destination);

    public async Task CaptureForCheckAsync(string destination)
    {
        using var file = File.Create(destination);
        await CaptureForCheckAsync(file);
    }
#endif

    private static string ColorValue(string? text, string fallback) => text is { Length: 7 } && text[0] == '#' &&
        text.Skip(1).All(Uri.IsHexDigit) ? text.ToUpperInvariant() : fallback;
}
