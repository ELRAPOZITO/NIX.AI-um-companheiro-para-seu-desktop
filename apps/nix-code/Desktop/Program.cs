namespace NixCode;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
#if DEBUG
        if (args is ["--amber-check", var amberOutput, var amberWorkspace] &&
            Environment.GetEnvironmentVariable("NIX_CODE_DATA_HOME") is { } profile && Path.IsPathFullyQualified(profile))
        {
            var window = new MainWindow(Settings.Load(), amberWorkspace);
            window.EnableAmberChecks(amberOutput);
            Application.Run(window);
            return;
        }
        if (args is ["--visual-smoke", var workspace, var output])
        {
            var window = new MainWindow(Settings.Load(), workspace);
            window.EnableVisualChecks(output);
            Application.Run(window);
            return;
        }
#endif
        Application.Run(new MainWindow(Settings.Load(), args.FirstOrDefault()));
    }
}
