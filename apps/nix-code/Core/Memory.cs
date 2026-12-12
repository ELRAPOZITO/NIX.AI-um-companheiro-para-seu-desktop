using System.Security.Cryptography;
using System.Text.Json;

namespace NixCode;

public enum Stage { Idle, Planning, Approval, Executing, Verifying, Completed, Failed, Cancelled, Interrupted, Online, Discovery, Replying }
public enum Permission { ReadOnly, Assisted, Workspace, Advanced }
public enum Risk { Read, Write, Git, Shell, Network }

public sealed record Receipt(DateTimeOffset At, string Tool, string Target, string Result);
public sealed record Checkpoint(string Goal, Stage Stage, string Plan, string? InFlight, List<Receipt> Receipts, bool PendingVerification = false);
public sealed record Activity(Stage Stage, string Detail)
{
    public string FaceState => Stage switch
    {
        Stage.Planning => "thinking",
        Stage.Approval => "approval",
        Stage.Executing or Stage.Verifying => "executing",
        Stage.Online => "online",
        Stage.Discovery => "discovery",
        Stage.Replying => "replying",
        Stage.Completed => "success",
        Stage.Failed => "error",
        Stage.Cancelled or Stage.Interrupted => "cancelled",
        _ => "idle",
    };
}

public sealed class MemoryStore
{
    private readonly string directory;
    private readonly string chatDirectory;
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, MaxDepth = 20 };
    public MemoryStore(string root, string workspace, Guid chat = default)
    {
        var id = Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(workspace.ToUpperInvariant())));
        directory = Path.Combine(root, "workspaces", id);
        chatDirectory = chat == Guid.Empty ? directory : Path.Combine(directory, "chats", chat.ToString("N"));
        Directory.CreateDirectory(chatDirectory);
    }

    public FileStream Lock() => new(Path.Combine(directory, "run.lock"), FileMode.OpenOrCreate,
        FileAccess.ReadWrite, FileShare.None);

    public Checkpoint? Load()
    {
        var checkpoint = Read<Checkpoint>("checkpoint.json");
        return checkpoint is { Stage: Stage.Planning or Stage.Executing or Stage.Approval or Stage.Verifying or Stage.Online or Stage.Discovery or Stage.Replying }
            ? checkpoint with { Stage = Stage.Interrupted } : checkpoint;
    }

    public void Save(Checkpoint checkpoint) => Write("checkpoint.json", checkpoint);
    public List<Change> Changes() => Read<List<Change>>("changes.json") ?? [];
    public IReadOnlyList<Message> Conversation() => Read<List<Message>>("conversation.json") ?? [];
    public void SaveConversation(IReadOnlyList<Message> messages) =>
        Write("conversation.json", messages.TakeLast(30).ToArray());

    public void Record(Change change)
    {
        var changes = Changes();
        changes.Add(change);
        Write("changes.json", changes.TakeLast(12).ToArray());
    }

    public void Forget(Change change)
    {
        var changes = Changes();
        changes.Remove(change);
        Write("changes.json", changes);
    }

    private T? Read<T>(string name)
    {
        var file = Path.Combine(Folder(name), name);
        if (!File.Exists(file))
            return default;
        using var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        if (stream.Length > 64 * 1024 * 1024)
            throw new IOException("O histórico local excede o limite suportado.");
        return JsonSerializer.Deserialize<T>(stream, Json);
    }

    private string Folder(string name) => name == "changes.json" ? directory : chatDirectory;

    private void Write<T>(string name, T value)
    {
        var folder = Folder(name);
        var target = Path.Combine(folder, name);
        var temp = Path.Combine(folder, Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                JsonSerializer.Serialize(stream, value, Json);
                stream.Flush(true);
            }
            File.Move(temp, target, true);
        }
        finally
        {
            if (File.Exists(temp))
                File.Delete(temp);
        }
    }
}
