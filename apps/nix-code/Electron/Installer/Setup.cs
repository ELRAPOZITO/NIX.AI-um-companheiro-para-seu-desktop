using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Instalador do Nix & Amber")]
[assembly: AssemblyProduct("Nix & Amber")]
[assembly: AssemblyVersion("0.1.0.0")]

internal static class Setup
{
    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr context);

    [STAThread]
    private static void Main()
    {
        using (var mutex = new Mutex(false, @"Local\NIXAmberElectronSetup"))
        {
            try { if (!mutex.WaitOne(0)) return; }
            catch (AbandonedMutexException) { }

            string session = Path.Combine(Path.GetTempPath(), "NixAmberSetup-" + Guid.NewGuid().ToString("N"));
            try
            {
                Directory.CreateDirectory(session);
                Directory.CreateDirectory(Path.Combine(session, "ui"));
                Extract("index.html", Path.Combine(session, "ui", "index.html"));
                Extract("WebView2Loader.dll", Path.Combine(session, "WebView2Loader.dll"));
                AppDomain.CurrentDomain.AssemblyResolve += ResolveRuntime;
                SetProcessDpiAwarenessContext(new IntPtr(-4));
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                OpenWindow(session);
            }
            catch (Exception ex)
            {
                MessageBox.Show("Falha ao iniciar o instalador. " + ex.Message,
                    "Nix & Amber", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                try { if (Directory.Exists(session)) Directory.Delete(session, true); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
                mutex.ReleaseMutex();
            }
        }
    }

    private static Assembly ResolveRuntime(object sender, ResolveEventArgs args)
    {
        string name = new AssemblyName(args.Name).Name;
        if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
        using (var resource = Assembly.GetExecutingAssembly().GetManifestResourceStream(name + ".dll"))
        using (var memory = new MemoryStream())
        {
            resource.CopyTo(memory);
            return Assembly.Load(memory.ToArray());
        }
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    private static void OpenWindow(string session)
    {
        using (var window = new InstallerWindow(session)) Application.Run(window);
    }

    internal static void Extract(string name, string destination, Action<long, long> report = null)
    {
        using (var resource = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var file = new FileStream(destination, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            if (report == null)
            {
                resource.CopyTo(file);
                return;
            }

            byte[] buffer = new byte[256 * 1024];
            int count;
            while ((count = resource.Read(buffer, 0, buffer.Length)) > 0)
            {
                file.Write(buffer, 0, count);
                report(file.Position, resource.Length);
            }
        }
    }
}

internal sealed class InstallerWindow : Form
{
    private const string Page = "https://setup.nix.local/index.html";
    private const string AppId = "{E3496EC3-D829-4487-AF57-6E3A696650F1}";
    private const string UninstallRegistry = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\";
    private const int PreparationShare = 12;
    private static readonly string DefaultDestination = RegisteredFolder(AppId) ?? Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "NIX Amber");
    private readonly string session;
    private readonly WebView2 browser;
    private bool installing;
    private bool installed;
    private bool choosingFolder;
    private string destination = DefaultDestination;

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr LoadLibraryEx(string filename, IntPtr file, uint flags);

    internal InstallerWindow(string session)
    {
        this.session = session;
        Text = "Instalador do Nix & Amber";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(1020, 630);
        MinimumSize = new Size(570, 490);
        BackColor = Color.FromArgb(33, 27, 24);
        browser = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
        Controls.Add(browser);
        Shown += InitializeBrowser;
        FormClosing += (sender, args) => { args.Cancel = installing; };
    }

    private async void InitializeBrowser(object sender, EventArgs args)
    {
        try
        {
            string loader = Path.Combine(session, "WebView2Loader.dll");
            if (LoadLibraryEx(loader, IntPtr.Zero, 0x00001100) == IntPtr.Zero)
                throw new InvalidOperationException("O carregador do WebView2 não pôde ser iniciado.");
            CoreWebView2Environment.SetLoaderDllFolderPath(session);
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(session, "profile"));
            await browser.EnsureCoreWebView2Async(environment);
            var core = browser.CoreWebView2;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.SetVirtualHostNameToFolderMapping("setup.nix.local", Path.Combine(session, "ui"),
                CoreWebView2HostResourceAccessKind.Deny);
            core.NewWindowRequested += (view, request) => request.Handled = true;
            core.NavigationStarting += (view, request) => request.Cancel = request.Uri != Page;
            core.WebMessageReceived += HandleMessage;
            core.Navigate(Page);
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "O instalador precisa do Microsoft Edge WebView2 Runtime. " + ex.Message,
                Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private async void HandleMessage(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != Page || installing || choosingFolder) return;
        string command;
        try { command = args.TryGetWebMessageAsString(); }
        catch (ArgumentException) { return; }

        if (command == "folder:current") ReportFolder();
        else if (command == "folder:browse" && !installed) ChooseFolder();
        else if ((command == "install:desktop" || command == "install:default") && !installed)
        {
            installing = true;
            try
            {
                IProgress<int> progress = new Progress<int>(percent =>
                    browser.CoreWebView2.PostWebMessageAsJson("{\"event\":\"progress\",\"percent\":" + percent + "}"));
                int result = await Task.Run(() => Install(command == "install:desktop", progress));
                if (result != 0)
                {
                    browser.CoreWebView2.PostWebMessageAsJson("{\"event\":\"error\",\"detail\":\"A instalação foi interrompida. Código " + result + ".\"}");
                    return;
                }
                installed = true;
                browser.CoreWebView2.PostWebMessageAsJson("{\"event\":\"installed\"}");
            }
            catch (InstallerFolderException ex)
            {
                ReportText("error", "detail", ex.Message);
            }
            catch
            {
                browser.CoreWebView2.PostWebMessageAsJson("{\"event\":\"error\",\"detail\":\"Não foi possível copiar os arquivos do instalador. Confira o espaço disponível e tente novamente.\"}");
            }
            finally { installing = false; }
        }
        else if (command == "close") Close();
        else if (command == "open" && installed)
        {
            try
            {
                Process.Start(new ProcessStartInfo(Path.Combine(destination, "NIX Amber.exe"))
                {
                    WorkingDirectory = destination,
                    UseShellExecute = true,
                });
                Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "O Nix & Amber foi instalado. Falha ao abrir: " + ex.Message,
                    Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }

    private void ReportText(string eventName, string property, string value)
    {
        string encoded = System.Web.HttpUtility.JavaScriptStringEncode(value, true);
        browser.CoreWebView2.PostWebMessageAsJson("{\"event\":\"" + eventName + "\",\"" + property + "\":" + encoded + "}");
    }

    private void ReportFolder()
    {
        ReportText("folder", "path", destination);
    }

    private void ChooseFolder()
    {
        choosingFolder = true;
        try
        {
            string initial = Directory.Exists(destination) ? destination : Path.GetDirectoryName(destination);
            string selected = WindowsFolderPicker.Show(Handle, initial);
            if (selected == null) return;
            string path = Path.GetFullPath(selected).TrimEnd(Path.DirectorySeparatorChar);
            ValidateFolder(path);
            destination = path;
            ReportFolder();
        }
        catch (InstallerFolderException ex)
        {
            ReportText("folder-error", "detail", ex.Message);
        }
        catch (Exception ex)
        {
            if (!(ex is IOException || ex is UnauthorizedAccessException || ex is ArgumentException || ex is COMException)) throw;
            ReportText("folder-error", "detail", "Não foi possível acessar essa pasta. Escolha outra pasta.");
        }
        finally { choosingFolder = false; }
    }

    private static string LocationKey(string path)
    {
        if (string.Equals(path, DefaultDestination, StringComparison.OrdinalIgnoreCase)) return "";
        using (var sha = SHA256.Create())
        {
            byte[] digest = sha.ComputeHash(Encoding.UTF8.GetBytes(path.ToUpperInvariant()));
            return BitConverter.ToString(digest, 0, 6).Replace("-", "");
        }
    }

    private static void ValidateFolder(string folder)
    {
        string root = Path.GetPathRoot(folder);
        if (root == null || root.Length >= folder.Length || root.StartsWith(@"\\", StringComparison.Ordinal))
            throw new InstallerFolderException("Escolha uma pasta dentro de uma unidade local.");

        if (!Directory.Exists(folder) || !Directory.EnumerateFileSystemEntries(folder).Any())
            return;

        string key = LocationKey(folder);
        string registeredId = AppId + (key.Length > 0 ? "-" + key : "");
        if (string.Equals(RegisteredFolder(registeredId), folder, StringComparison.OrdinalIgnoreCase))
            return;
        throw new InstallerFolderException("Escolha uma pasta vazia ou a pasta usada por esta instalação do Nix & Amber.");
    }

    private static string RegisteredFolder(string id)
    {
        using (var entry = Registry.CurrentUser.OpenSubKey(UninstallRegistry + id + "_is1"))
        {
            string registered = entry == null ? null : entry.GetValue("InstallLocation") as string;
            return Directory.Exists(registered) ? registered.TrimEnd('\\') : null;
        }
    }

    private int Install(bool desktop, IProgress<int> progress)
    {
        ValidateFolder(destination);
        string payload = Path.Combine(session, "payload.exe");
        string progressFile = Path.Combine(session, "install-progress.txt");
        int lastPercent = -1;
        Action<int> report = percent =>
        {
            if (percent <= lastPercent) return;
            lastPercent = percent;
            progress.Report(percent);
        };
        try
        {
            File.Delete(progressFile);
            Setup.Extract("payload.exe", payload, (copied, total) =>
                report((int)(copied * PreparationShare / total)));
            var start = new ProcessStartInfo(payload)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
                Arguments = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /RESTARTEXITCODE=3010 " +
                    "/LANG=pt /DIR=\"" + destination + "\" /NIXLocation=" + LocationKey(destination) +
                    " /NIXProgressFile=\"" + progressFile + "\" /TASKS=\"" + (desktop ? "desktopicon" : "") + "\"",
            };
            using (var process = Process.Start(start))
            {
                while (!process.WaitForExit(80))
                {
                    int percent = ReadInnoProgress(progressFile);
                    if (percent >= 0)
                        report(PreparationShare + percent * (99 - PreparationShare) / 100);
                }
                return process.ExitCode;
            }
        }
        finally
        {
            try { File.Delete(payload); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    private static int ReadInnoProgress(string path)
    {
        try
        {
            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            using (var reader = new StreamReader(stream, Encoding.ASCII))
            {
                string content = reader.ReadToEnd();
                int end = content.LastIndexOf('\n');
                if (end < 0) return -1;
                int start = end > 0 ? content.LastIndexOf('\n', end - 1) + 1 : 0;
                int percent;
                if (int.TryParse(content.Substring(start, end - start), out percent) && percent >= 0 && percent <= 100)
                    return percent;
            }
        }
        catch (IOException) { }
        return -1;
    }
}

internal sealed class InstallerFolderException : Exception
{
    internal InstallerFolderException(string message) : base(message) { }
}
