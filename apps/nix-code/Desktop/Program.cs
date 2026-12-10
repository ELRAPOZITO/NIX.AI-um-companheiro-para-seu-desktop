namespace NixCode;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
#if DEBUG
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
