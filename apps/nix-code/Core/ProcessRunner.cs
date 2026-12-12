using System.Diagnostics;
using System.Text;

namespace NixCode;

public sealed record ProcessResult(int ExitCode, string Stdout, string Stderr, bool Truncated);
public sealed record ProcessRequest(string Executable, IReadOnlyList<string> Arguments, string Directory,
    Encoding? OutputEncoding = null, IReadOnlyDictionary<string, string>? Environment = null);

public static class ProcessRunner
{
    private const int OutputLimit = 64_000;
    public static async Task<ProcessResult> RunAsync(ProcessRequest request, Action<string>? onOutput,
        TimeSpan timeout, CancellationToken cancellation)
    {
        cancellation.ThrowIfCancellationRequested();
        if (!Path.IsPathFullyQualified(request.Executable))
            throw new InvalidOperationException("Selecione um executável por caminho absoluto.");
        using var process = new Process { StartInfo = StartInfo(request) };
        if (!process.Start())
            throw new IOException("Não foi possível iniciar o processo.");

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        deadline.CancelAfter(timeout);
        var remaining = OutputLimit;
        var truncated = false;
        var stdout = CaptureAsync(process.StandardOutput);
        var stderr = CaptureAsync(process.StandardError);
        try
        {
            await process.WaitForExitAsync(deadline.Token);
            await Task.WhenAll(stdout, stderr).WaitAsync(deadline.Token);
        }
        catch (OperationCanceledException)
        {
            TryStop(process);
            try { await process.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(2)); }
            catch (TimeoutException) { }
            if (!cancellation.IsCancellationRequested)
                throw new TimeoutException("O processo ultrapassou o tempo autorizado.");
            throw;
        }
        return new(process.ExitCode, await stdout, await stderr, truncated);

        async Task<string> CaptureAsync(StreamReader reader)
        {
            var output = new StringBuilder();
            var buffer = new char[2048];
            while (true)
            {
                var length = await reader.ReadAsync(buffer.AsMemory(), deadline.Token);
                if (length == 0)
                    break;
                var available = Math.Clamp(Interlocked.Add(ref remaining, -length) + length, 0, length);
                if (available < length)
                    truncated = true;
                if (available == 0)
                    continue;
                var chunk = new string(buffer, 0, available);
                output.Append(chunk);
                onOutput?.Invoke(chunk);
            }
            return output.ToString();
        }
    }

    public static ProcessStartInfo StartInfo(ProcessRequest request)
    {
        var info = new ProcessStartInfo(request.Executable)
        {
            WorkingDirectory = request.Directory,
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = request.OutputEncoding ?? Encoding.UTF8,
            StandardErrorEncoding = request.OutputEncoding ?? Encoding.UTF8
        };
        foreach (var argument in request.Arguments)
            info.ArgumentList.Add(argument);
        if (request.Environment is not null)
        {
            foreach (var name in info.Environment.Keys.Where(key => key.StartsWith("GIT_", StringComparison.OrdinalIgnoreCase)).ToArray())
                info.Environment.Remove(name);
            foreach (var (key, value) in request.Environment)
                info.Environment[key] = value;
        }
        return info;
    }

    public static void TryStop(Process process)
    {
        try { process.Kill(entireProcessTree: true); }
        catch (InvalidOperationException) { }
        catch (System.ComponentModel.Win32Exception) { }
    }

    public static string SystemExecutable(string name) =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), name);

    public static ProcessRequest Shell(string root, string command, string? distribution)
    {
        if (string.IsNullOrWhiteSpace(command) || command.Length > 4096 ||
            command.Any(c => char.IsControl(c) || char.GetUnicodeCategory(c) == System.Globalization.UnicodeCategory.Format))
            throw new ArgumentException("Informe um comando de uma linha, de até 4.096 caracteres.");
        if (distribution is not null)
        {
            if (!System.Text.RegularExpressions.Regex.IsMatch(distribution, @"^[\w.-]{1,80}$") || distribution.StartsWith('-'))
                throw new ArgumentException("Distribuição WSL inválida.");
            var linux = PathForWsl(root, distribution);
            return new(SystemExecutable("wsl.exe"), ["--distribution", distribution,
                "--cd", linux, "--exec", "/bin/bash", "--noprofile", "--norc", "-c", command],
                Environment.GetFolderPath(Environment.SpecialFolder.Windows));
        }
        if (root.StartsWith(@"\\", StringComparison.Ordinal))
            throw new ArgumentException("Selecione a distribuição correspondente a este workspace Linux.");
        var executable = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),
            "WindowsPowerShell", "v1.0", "powershell.exe");
        const string prelude = "$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.UTF8Encoding]::new(); ";
        var script = prelude + command + "\nif (-not $?) { exit 1 }; if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }";
        return new(executable, ["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand",
            Convert.ToBase64String(Encoding.Unicode.GetBytes(script))], root);
    }

    public static string PathForWsl(string root, string distribution)
    {
        var path = root.Replace('\\', '/');
        if (path.StartsWith("//wsl.localhost/", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("//wsl$/", StringComparison.OrdinalIgnoreCase))
        {
            var parts = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length < 3 || !parts[1].Equals(distribution, StringComparison.OrdinalIgnoreCase))
                throw new ArgumentException("A pasta pertence a outra distribuição WSL.");
            return "/" + string.Join('/', parts.Skip(2));
        }
        if (path.Length >= 3 && char.IsAsciiLetter(path[0]) && path[1..3] == ":/")
            return "/mnt/" + char.ToLowerInvariant(path[0]) + "/" + path[3..];
        throw new ArgumentException("Não foi possível mapear o caminho para o WSL.");
    }
}
