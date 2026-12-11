using System.Drawing.Drawing2D;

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
            Command(L("Sobre o NIX Code", "About NIX Code"), () => EditSettings(SettingsSection.Profile))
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
            heading.Text = account.Text;
            heading.Caption = L("Neste computador", "On this computer");
            heading.AccessibleName = heading.Text + " · " + heading.Caption;
            heading.Size = new Size(Ui(238), Ui(57));
            menu.MinimumSize = new Size(Ui(245), 0);
            menu.Show(account, new Point(Ui(19), -Ui(6)), ToolStripDropDownDirection.AboveRight);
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
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using var gold = new SolidBrush(Theme.AvatarFill);
            var avatar = new Rectangle(Ui(12), (Height - Ui(36)) / 2, Ui(36), Ui(36));
            g.FillEllipse(gold, avatar);
            var initials = string.Concat((Text ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2)
                .Select(part => System.Globalization.StringInfo.GetNextTextElement(part).ToUpperInvariant()));
            TextRenderer.DrawText(g, initials, Theme.Semibold, avatar,
                Theme.HighContrast ? SystemColors.HighlightText : Theme.Ink,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
            var x = avatar.Right + Ui(10);
            var size = Math.Max(1, Width - x - Ui(8));
            var flags = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix;
            TextRenderer.DrawText(g, Text, Theme.Semibold, new Rectangle(x, Ui(8), size, Ui(24)), Theme.Ink, flags);
            TextRenderer.DrawText(g, Caption, Theme.Small, new Rectangle(x, Ui(30), size, Ui(19)), Theme.Muted, flags);
        }
    }
}
