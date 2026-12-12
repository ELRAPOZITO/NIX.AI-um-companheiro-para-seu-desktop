namespace NixCode;

internal sealed partial class MainWindow
{
    private static readonly Font ModeSelectorFont = new(Theme.Brand.FontFamily, 18, Theme.Brand.Style);
    private static readonly Font CompactModeSelectorFont = new(Theme.Brand.FontFamily, 16, Theme.Brand.Style);
    private static readonly Font ModeSuffixFont = AmberFonts.CreateLight(Theme.Sans, 15.5f);
    private static readonly Font CompactModeSuffixFont = AmberFonts.CreateLight(Theme.Sans, 14);
    private FluentButton? modeSelector;
    private ChatEntry? lastAiChat;
    private ChatEntry? lastAmberChat;

    private bool InAiMode => activeChat?.Companion ?? true;

    private FluentButton BuildModeSelector()
    {
        var menu = Theme.Menu();
        menu.ShowItemToolTips = true;
        menu.ShowCheckMargin = true;
        var button = new ModeSelectorButton();
        modeSelector = button;
        button.AutoSize = false;
        button.MinimumSize = Size.Empty;
        button.Font = ModeSelectorFont;
        button.WithColors(foreground: () => Theme.Pick(AmberTheme.BrandGold, SystemColors.WindowText));
        button.TextAlign = ContentAlignment.MiddleLeft;
        button.TrailingGlyph = FluentIcon.Down;
        button.Click += (_, _) =>
        {
            ClearMenu(menu.Items);
            AddModeOptions(menu.Items);
            menu.MinimumSize = new Size(Ui(212), 0);
            menu.Show(button, new Point(0, button.Height + Ui(3)));
        };
        menu.Closed += (_, e) => RestoreComposerFocus(button, e);
        button.Disposed += (_, _) => menu.Dispose();
        idleControls.Add(button);
        UpdateModeSelector();
        return button;
    }

    private sealed class ModeSelectorButton : FluentButton
    {
        protected override void DrawLabel(Graphics graphics, Brush ink, RectangleF bounds, StringFormat formatting)
        {
            const string prefix = "NIX";
            using var measure = StringFormat.GenericTypographic;
            var width = graphics.MeasureString(prefix, Font, PointF.Empty, measure).Width;
            var suffixLeft = bounds.Left + width + LogicalToDeviceUnits(5);
            graphics.DrawString(prefix, Font, ink, bounds, formatting);
            if (suffixLeft >= bounds.Right) return;

            var suffixFont = Font == CompactModeSelectorFont ? CompactModeSuffixFont : ModeSuffixFont;
            var suffix = RectangleF.FromLTRB(suffixLeft, bounds.Top, bounds.Right, bounds.Bottom);
            graphics.DrawString(Text[(prefix.Length + 1)..], suffixFont, ink, suffix, formatting);
        }
    }

    private void UpdateModeSelector()
    {
        if (activeChat is { } current)
        {
            if (current.Companion) lastAiChat = current;
            else lastAmberChat = current;
        }

        if (modeSelector is not { } button) return;
        button.Text = InAiMode ? "NIX AI" : "NIX Amber";
        button.AccessibleName = L("Alternar modo", "Switch mode") + " · " + button.Text;
        button.AccessibleDescription = L("Selecionar NIX AI ou NIX Amber.", "Choose NIX AI or NIX Amber.");
        button.Invalidate();
    }

    private void AddModeOptions(ToolStripItemCollection items)
    {
        Add(true, "NIX AI", L("Conversar com o NIX.", "Chat with NIX."), FluentIcon.Chat);
        Add(false, "NIX Amber", L("Trabalhar com projetos e arquivos.", "Work with projects and files."), FluentIcon.Projects);

        void Add(bool ai, string name, string description, FluentIcon icon)
        {
            var item = Command(name, () => SwitchNixMode(ai), icon: icon);
            item.Checked = InAiMode == ai;
            item.AccessibleDescription = description;
            item.ToolTipText = description;
            items.Add(item);
        }
    }

    private void SwitchNixMode(bool ai)
    {
        if (job is not null || settingsView is not null || InAiMode == ai) return;

        var remembered = ai ? lastAiChat : lastAmberChat;
        var entries = chatCatalog.Read();
        if (remembered is not null)
            remembered = entries.FirstOrDefault(entry => SameChat(remembered, entry)) ?? remembered;
        static bool CanOpen(ChatEntry entry, bool mode) => entry.Companion == mode && !entry.Archived &&
            (entry.Workspace is null || Directory.Exists(entry.Workspace));

        var target = remembered is not null && CanOpen(remembered, ai) ? remembered :
            entries.Where(entry => CanOpen(entry, ai)).MaxBy(entry => entry.Updated);
        if (!TryOpenChat(target ?? Draft(null, ai), recordNavigation: true)) return;
        if (navigationOverlayOpen) CloseNavigationOverlay(false);
        taskInput.Focus();
    }
}
