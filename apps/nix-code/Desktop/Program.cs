namespace NixCode;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
#if DEBUG
        if (args is [var amberCheck, var amberOutput, var amberWorkspace] &&
            amberCheck is "--amber-check" or "--amber-retest" or "--amber-polish" &&
            Environment.GetEnvironmentVariable("NIX_CODE_DATA_HOME") is { } profile && Path.IsPathFullyQualified(profile))
        {
            var window = new MainWindow(Settings.Load(), amberWorkspace);
            if (amberCheck == "--amber-retest") window.EnableAmberRetests(amberOutput);
            else if (amberCheck == "--amber-polish") window.EnableAmberPolishChecks(amberOutput);
            else window.EnableAmberChecks(amberOutput);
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
