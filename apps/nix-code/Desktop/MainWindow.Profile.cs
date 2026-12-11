namespace NixCode;

internal sealed partial class MainWindow
{
    private void BuildProfileMenu()
    {
        var menu = Theme.Menu();
        var heading = new ProfileHeading { AccessibleRole = AccessibleRole.StaticText };
        var appearance = ProfileCommand(L("Personalização", "Personalization"), FluentIcon.Favorite,
            () => EditSettings(SettingsSection.Appearance));
        var profile = ProfileCommand(L("Perfil local", "Local profile"), FluentIcon.Person,
            () => EditSettings(SettingsSection.Profile));
        var settings = ProfileCommand(L("Configurações", "Settings"), FluentIcon.Settings, EditSettings, "Ctrl+,");
        var help = new ToolStripMenuItem(L("Ajuda", "Help")) { Image = Theme.MenuGlyph(FluentIcon.Info) };
        help.DropDownItems.AddRange([
            Command(L("Documentação", "Documentation"), () => OpenLink(new Uri(Settings.OfficialRepo + "#readme"))),
            Command(L("Diagnóstico e suporte", "Diagnostics and support"), () => EditSettings(SettingsSection.Diagnostics)),
            Command(L("Sobre o NIX Amber", "About NIX Amber"), () => EditSettings(SettingsSection.Profile))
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
            heading.Size = new Size(Ui(270 - 12), Ui(39));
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
        item.Image = Theme.MenuGlyph(glyph);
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
            var inset = Ui(12);
            var available = Math.Max(1, Math.Min(Width, Owner.ClientSize.Width - Bounds.Left) - inset * 2);
            var captionWidth = TextRenderer.MeasureText(g, Caption, Theme.Small, Size.Empty, TextFormatFlags.NoPadding).Width + inset;
            TextRenderer.DrawText(g, Text, Theme.Semibold,
                new Rectangle(inset, 0, Math.Max(1, available - captionWidth), Height), Theme.Ink, flags);
            TextRenderer.DrawText(g, Caption, Theme.Small, new Rectangle(inset, 0, available, Height),
                Theme.Muted, flags | TextFormatFlags.Right);
        }
    }
}
