using System.Text.Json;

namespace NixCode;

public sealed record ChatEntry(Guid Id, string? Workspace, string Title, bool Pinned, DateTimeOffset Updated, bool Companion)
{
    public bool Archived { get; init; }
    public override string ToString() => Title;
}

public sealed class ChatCatalog(string root)
{
    private readonly string location = Path.Combine(root, "chat-index.json");
    public IReadOnlyList<ChatEntry> Read()
    {
        if (!File.Exists(location)) return [];
        using var file = new FileStream(location, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        if (file.Length > 4_000_000) throw new IOException("O índice de conversas excedeu o limite.");
        return JsonSerializer.Deserialize<ChatEntry[]>(file) ?? [];
    }

    public ChatEntry Commit(ChatEntry entry)
    {
        Directory.CreateDirectory(root);
        using var mutex = new FileStream(location + ".lock", FileMode.OpenOrCreate, FileAccess.Write, FileShare.None);
        var all = Read().Where(item => item.Id != entry.Id ||
            !string.Equals(item.Workspace, entry.Workspace, StringComparison.OrdinalIgnoreCase)).ToList();
        all.Add(entry);
        var temp = Path.Combine(root, Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            using (var file = File.Create(temp))
            {
                JsonSerializer.Serialize(file, all);
                file.Flush(true);
            }
            File.Move(temp, location, true);
        }
        finally
        {
            if (File.Exists(temp)) File.Delete(temp);
        }
        return entry;
    }
}
