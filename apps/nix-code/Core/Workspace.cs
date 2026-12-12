using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32.SafeHandles;

namespace NixCode;

public sealed record SourceFile(string Path, string Text, string Hash, bool Bom, string Newline);
public sealed record Change(string Path, string? BeforeHash, string AfterHash, string? Before, bool Bom, string After);

public sealed class Workspace
{
    public const int MaxFile = 256 * 1024;
    public string Root { get; }
    private readonly SemaphoreSlim mutation = new(1);
    private static readonly UTF8Encoding Utf8 = new(false, true);
    private static readonly Regex Restricted = new(
        @"(^\.|\.nix-(safety|undo)-|^(node_modules|vendor|bin|obj|dist|target|build|credentials?|secrets?|id_rsa|id_ed25519)(\.|$)|\.(pem|key|pfx|p12|jks|keystore|kdbx|crt)$|^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$))",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));

    public Workspace(string root)
    {
        if (!Path.IsPathFullyQualified(root) || root.StartsWith(@"\\?\", StringComparison.Ordinal) ||
            root.StartsWith(@"\\.\", StringComparison.Ordinal) ||
            (root.StartsWith(@"\\", StringComparison.Ordinal) &&
             !root.StartsWith(@"\\wsl.localhost\", StringComparison.OrdinalIgnoreCase) &&
             !root.StartsWith(@"\\wsl$\", StringComparison.OrdinalIgnoreCase)))
            throw new IOException("Selecione uma pasta local ou uma pasta WSL.");
        Root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(root));
        if (Directory.GetParent(Root) is null)
            throw new IOException("Selecione a pasta do projeto.");
        for (var current = new DirectoryInfo(Root); current is not null; current = current.Parent)
        {
            if (!current.Exists || current.Attributes.HasFlag(FileAttributes.ReparsePoint))
                throw new IOException("O workspace precisa existir e ter um caminho sem links.");
        }
    }

    public string Resolve(string path, bool allowMissingLeaf = false)
    {
        if (string.IsNullOrWhiteSpace(path) || path.Length > 512 || Path.IsPathRooted(path))
            throw new IOException("Informe um caminho relativo dentro do workspace.");
        var parts = path.Split(['/', '\\']);
        var current = Root;
        for (int i = 0; i < parts.Length; i++)
        {
            var part = parts[i];
            if (part.Length == 0 || part != part.Trim() || part.EndsWith('.') ||
                part.Any(c => char.IsControl(c) || "<>:\"|?*~".Contains(c)) || Restricted.IsMatch(part))
                throw new IOException("Caminho protegido ou inválido.");
            current = Path.Combine(current, part);
            try
            {
                if (File.GetAttributes(current).HasFlag(FileAttributes.ReparsePoint))
                    throw new IOException("Links e junções são bloqueados.");
            }
            catch (FileNotFoundException) when (allowMissingLeaf && i == parts.Length - 1) { }
        }
        if (IgnoreRules.Matches(Root, path))
            throw new IOException("O caminho está excluído pelas regras do projeto.");
        return current;
    }

    public void CreateDirectory(string relative)
    {
        var location = Resolve(relative, true);
        using var parents = new DirectoryGuard(Path.GetDirectoryName(location)!);
        if (Resolve(relative, true) != location || File.Exists(location) || Directory.Exists(location))
            throw new IOException("O diretório já existe ou o caminho mudou.");
        Directory.CreateDirectory(location);
    }

    public IReadOnlyList<string> List(string directory = "", int limit = 800)
    {
        var start = directory.Length == 0 ? Root : Resolve(directory);
        var pending = new Queue<string>();
        pending.Enqueue(start);
        var found = new List<string>();
        var inspected = 0;
        while (pending.TryDequeue(out var current) && found.Count < limit && inspected < limit * 8)
        {
            using var guarded = new DirectoryGuard(current);
            if (current != Root) Resolve(Path.GetRelativePath(Root, current));
            foreach (var entry in Directory.EnumerateFileSystemEntries(current))
            {
                if (++inspected > limit * 8 || found.Count == limit)
                    break;
                var relative = Path.GetRelativePath(Root, entry).Replace('\\', '/');
                try
                {
                    if (File.GetAttributes(Resolve(relative)).HasFlag(FileAttributes.Directory))
                        pending.Enqueue(entry);
                    else
                        found.Add(relative);
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
        found.Sort(StringComparer.OrdinalIgnoreCase);
        return found;
    }

    public SourceFile Read(string relative)
    {
        var file = Resolve(relative);
        using var parents = new DirectoryGuard(Path.GetDirectoryName(file)!);
        if (Resolve(relative) != file) throw new IOException("O caminho mudou.");
        using var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read);
        VerifyOpenFile(stream, file);
        if (stream.Length > MaxFile)
            throw new IOException("Arquivo maior que 256 KiB.");
        var bytes = new byte[checked((int)stream.Length)];
        stream.ReadExactly(bytes);
        var bom = bytes.AsSpan().StartsWith(Encoding.UTF8.Preamble);
        var text = Utf8.GetString(bytes.AsSpan(bom ? 3 : 0));
        if (text.Contains('\0'))
            throw new IOException("Somente arquivos de texto UTF-8 são aceitos.");
        return new(relative, text, Convert.ToHexString(SHA256.HashData(bytes)), bom,
            text.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n");
    }

    public async Task<Change> SaveAsync(string path, string? expectedHash, string content,
        CancellationToken cancellation, bool? preserveBom = null)
    {
        await mutation.WaitAsync(cancellation);
        try
        {
            var destination = Resolve(path, true);
            using var parents = new DirectoryGuard(Path.GetDirectoryName(destination)!);
            if (Resolve(path, true) != destination) throw new IOException("O caminho mudou.");
            SourceFile? before = File.Exists(destination) ? Read(path) : null;
            if (!string.Equals(before?.Hash, expectedHash, StringComparison.OrdinalIgnoreCase))
                throw new IOException("O arquivo mudou. Leia a versão atual antes de editar.");
            var bom = preserveBom ?? before?.Bom ?? false;
            var contents = Utf8.GetBytes(bom ? "\uFEFF" + content : content);
            if (contents.Length > MaxFile || content.Contains('\0'))
                throw new IOException("O conteúdo excede os limites para arquivos de texto.");
            var temp = Path.Combine(Path.GetDirectoryName(destination)!, ".nix-" + Guid.NewGuid().ToString("N"));
            try
            {
                using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    await output.WriteAsync(contents, cancellation);
                    output.Flush(true);
                }
                cancellation.ThrowIfCancellationRequested();
                if (Resolve(path, true) != destination ||
                    (!string.Equals(File.Exists(destination) ? Read(path).Hash : null, expectedHash,
                        StringComparison.OrdinalIgnoreCase)))
                    throw new IOException("O arquivo mudou durante a edição.");
                if (expectedHash is null)
                    File.Move(temp, destination);
                else
                    ReplaceWithBackup(temp, destination, expectedHash);
                return new(path, before?.Hash, Convert.ToHexString(SHA256.HashData(contents)),
                    before?.Text, bom, content);
            }
            finally
            {
                if (File.Exists(temp))
                    File.Delete(temp);
            }
        }
        finally { mutation.Release(); }
    }

    public async Task UndoAsync(Change change, CancellationToken cancellation)
    {
        if (change.Before is not null)
        {
            await SaveAsync(change.Path, change.AfterHash, change.Before, cancellation, change.Bom);
            return;
        }

        await mutation.WaitAsync(cancellation);
        try
        {
            var path = Resolve(change.Path);
            using var parents = new DirectoryGuard(Path.GetDirectoryName(path)!);
            if (Read(change.Path).Hash != change.AfterHash)
                throw new IOException("O arquivo mudou. Revise a versão atual antes de desfazer.");
            var saved = path + ".nix-undo-" + Guid.NewGuid().ToString("N");
            File.Move(path, saved);
            if (!MatchesHash(saved, change.AfterHash))
            {
                if (!File.Exists(path)) File.Move(saved, path);
                throw new IOException("O arquivo mudou durante a operação de desfazer.");
            }
            File.Delete(saved);
        }
        finally { mutation.Release(); }
    }

    public async Task<Change> EditAsync(string path, string hash, string oldText, string newText, CancellationToken cancellation)
    {
        var current = Read(path);
        var needle = Normalize(oldText, current.Newline);
        var first = current.Text.IndexOf(needle, StringComparison.Ordinal);
        if (needle.Length == 0 || first < 0 || current.Text.IndexOf(needle, first + 1, StringComparison.Ordinal) >= 0)
            throw new IOException("O trecho antigo deve ocorrer exatamente uma vez.");
        var text = current.Text[..first] + Normalize(newText, current.Newline) + current.Text[(first + needle.Length)..];
        return await SaveAsync(path, hash, text, cancellation);
    }

    private static void ReplaceWithBackup(string temp, string destination, string expectedHash)
    {
        var backup = destination + ".nix-safety-" + Guid.NewGuid().ToString("N");
        if (destination.StartsWith(@"\\", StringComparison.Ordinal))
        {
            // O compartilhamento do WSL implementa rename, mas não ReplaceFileW.
            File.Move(destination, backup);
            try
            {
                if (!MatchesHash(backup, expectedHash))
                    throw new IOException("O arquivo mudou antes da substituição.");
                File.Move(temp, destination);
                File.Delete(backup);
            }
            catch (IOException ex)
            {
                try
                {
                    if (!File.Exists(destination)) File.Move(backup, destination);
                }
                catch (IOException) { }
                throw new IOException("A edição no compartilhamento foi interrompida. Revise o arquivo e o backup " +
                    Path.GetFileName(backup) + ".", ex);
            }
            return;
        }
        File.Replace(temp, destination, backup);
        if (MatchesHash(backup, expectedHash))
        {
            File.Delete(backup);
            return;
        }
        throw new IOException("Alteração concorrente detectada. A versão anterior foi guardada em " +
            Path.GetFileName(backup) + ".");
    }

    private static bool MatchesHash(string path, string hash)
    {
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        VerifyOpenFile(stream, path);
        return Convert.ToHexString(SHA256.HashData(stream)).Equals(hash, StringComparison.OrdinalIgnoreCase);
    }

    public static string Normalize(string text, string newline) =>
        text.ReplaceLineEndings(newline);

    private static void VerifyOpenFile(FileStream stream, string expected)
    {
        if (!OperatingSystem.IsWindows())
            return;
        if (!Native.GetFileInformationByHandle(stream.SafeFileHandle, out var info))
            throw new IOException("Não foi possível inspecionar o arquivo.", new Win32Exception());
        if (info.Links != 1 || (info.Attributes & (uint)FileAttributes.ReparsePoint) != 0)
            throw new IOException("Links físicos e links simbólicos são bloqueados.");
        var final = new StringBuilder(32768);
        var count = Native.GetFinalPathNameByHandle(stream.SafeFileHandle, final, (uint)final.Capacity, 0);
        var canonical = final.ToString();
        var prefix = expected.StartsWith(@"\\", StringComparison.Ordinal) ? @"\\?\UNC\" + expected[2..] : @"\\?\" + expected;
        if (count == 0 || count >= final.Capacity || !prefix.Equals(canonical, StringComparison.OrdinalIgnoreCase))
            throw new IOException("O caminho aberto pelo Windows difere do caminho solicitado.");
    }

    private static class Native
    {
        [StructLayout(LayoutKind.Sequential)]
        public struct FileInfo
        {
            public uint Attributes, CreationLo, CreationHi, AccessLo, AccessHi, WriteLo, WriteHi,
                Volume, SizeHi, SizeLo, Links, IndexHi, IndexLo;
        }

        [DllImport("kernel32", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool GetFileInformationByHandle(SafeFileHandle handle, out FileInfo info);

        [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern uint GetFinalPathNameByHandle(SafeFileHandle handle, StringBuilder result, uint size, uint flags);
    }
}
