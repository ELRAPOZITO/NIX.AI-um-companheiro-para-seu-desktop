using System.Drawing.Drawing2D;

namespace NixCode;

internal sealed partial class MainWindow
{
    private void BuildProfileMenu()
    {
        var menu = Theme.Menu();
        var heading = new ProfileHeading { AccessibleRole = AccessibleRole.StaticText };
        var appearance = ProfileCommand(L("Personalização", "Personalization"), FluentIcon.Appearance,
            () => EditSettings(SettingsSection.Appearance));
        var profile = ProfileCommand(L("Perfil local", "Local profile"), FluentIcon.Person,
            () => EditSettings(SettingsSection.Profile));
        var settings = ProfileCommand(L("Configurações", "Settings"), FluentIcon.Settings, EditSettings, "Ctrl+,");
        var help = new ToolStripMenuItem(L("Ajuda", "Help"));
        Theme.SetMenuIcon(help, FluentIcon.Info);
        help.DropDownItems.AddRange([
            Command(L("Documentação", "Documentation"), () => OpenLink(new Uri(Settings.OfficialRepo + "#readme")), icon: FluentIcon.File),
            Command(L("Diagnóstico e suporte", "Diagnostics and support"), () => EditSettings(SettingsSection.Diagnostics), icon: FluentIcon.Info),
            Command(L("Sobre o NIX Amber", "About NIX Amber"), () => EditSettings(SettingsSection.Profile), icon: FluentIcon.Person)
        ]);
        StyleTitlePopup(help);
        var quit = ProfileCommand(L("Sair", "Exit"), FluentIcon.Exit, Close);
        menu.Items.AddRange([heading, new ToolStripSeparator(), appearance, profile, settings,
            new ToolStripSeparator(), help, quit]);
        menu.Opened += (_, _) =>
        {
            var workArea = Screen.FromControl(account).WorkingArea;
            var anchor = account.PointToScreen(Point.Empty).Y - Ui(6);
            if (menu.Bottom > anchor) menu.Top = Math.Max(workArea.Top, anchor - menu.Height);
        };
        account.Click += (_, _) =>
        {
            heading.Text = string.IsNullOrWhiteSpace(options.Alias) ? "NIX" : options.Alias;
            heading.Caption = L("Perfil local", "Local profile");
            heading.AccessibleName = heading.Text + " · " + heading.Caption;
            // The native image and arrow columns are added to the heading width.
            heading.Size = new Size(Ui(212), Ui(62));
            menu.MinimumSize = new Size(Ui(270), 0);
            menu.Show(account, new Point(account.Width + Ui(AmberTheme.MenuGap), -Ui(AmberTheme.MenuGap)), ToolStripDropDownDirection.AboveRight);
#if DEBUG
            amberActiveMenu = menu;
#endif
        };
        FormClosed += (_, _) => menu.Dispose();
    }

    private ToolStripMenuItem ProfileCommand(string text, FluentIcon glyph, Action action, string shortcut = "")
    {
        var item = Command(text, action, shortcut);
        Theme.SetMenuIcon(item, glyph);
        return item;
    }

    private sealed class ProfileHeading : ToolStripItem
    {
        public string Caption = "";

        public ProfileHeading() => AutoSize = false;

        protected override void OnPaint(PaintEventArgs e)
        {
            if (Owner is null) return;
            var scale = Owner.DeviceDpi / 96f;
            int Ui(int value) => (int)Math.Round(scale * value);
            var g = e.Graphics;
            var flags = TextFormatFlags.NoPadding | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine |
                TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix;
            var inset = Ui(14);
            var avatar = new Rectangle(inset, (Height - Ui(36)) / 2, Ui(36), Ui(36));
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using var fill = new LinearGradientBrush(avatar, Theme.Pick(AmberTheme.HomeLight, SystemColors.Highlight),
                Theme.Pick(AmberTheme.Avatar, SystemColors.Highlight), LinearGradientMode.ForwardDiagonal);
            g.FillEllipse(fill, avatar);
            var initials = string.Concat((Text ?? "NIX").Split(' ', StringSplitOptions.RemoveEmptyEntries)
                .Take(2).Select(word => System.Globalization.StringInfo.GetNextTextElement(word))).ToUpperInvariant();
            TextRenderer.DrawText(g, initials, Theme.Semibold, avatar,
                Theme.Pick(AmberTheme.HomeInk, SystemColors.HighlightText), flags | TextFormatFlags.HorizontalCenter);
            var textLeft = avatar.Right + Ui(12);
            var available = Math.Max(1, Math.Min(Width, Owner.ClientSize.Width - Bounds.Left) - textLeft - inset);
            TextRenderer.DrawText(g, Text, Theme.Semibold,
                new Rectangle(textLeft, Ui(12), available, Ui(21)), Theme.Ink, flags);
            TextRenderer.DrawText(g, Caption, Theme.Small, new Rectangle(textLeft, Ui(33), available, Ui(17)),
                Theme.Muted, flags);
        }
    }
}
