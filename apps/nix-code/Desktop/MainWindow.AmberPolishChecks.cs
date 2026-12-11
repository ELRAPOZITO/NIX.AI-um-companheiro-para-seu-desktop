#if DEBUG
namespace NixCode;

internal sealed partial class MainWindow
{
    internal void EnableAmberPolishChecks(string output)
    {
        Load += (_, _) => LayoutForAmberRetest(1280, 688);
        Shown += async (_, _) =>
        {
            Directory.CreateDirectory(output);
            var report = Path.Combine(output, "polimento-windows.txt");
            using var deadline = new CancellationTokenSource(TimeSpan.FromMinutes(2));
            var ct = deadline.Token;
            void Log(string value) => File.AppendAllText(report, value + Environment.NewLine);
            Task Settle() => Task.Delay(330, ct);
            Rectangle Box(Control control) => control.RectangleToScreen(control.ClientRectangle);

            void Shot(string name, params (string Name, ToolStripDropDown Menu)[] menus)
            {
                CaptureAmberWindow(output, name);
                if (!File.Exists(Path.Combine(output, name + ".png")))
                    throw new InvalidOperationException("A janela não produziu a captura " + name);
                var folder = Path.Combine(output, "recortes");
                Directory.CreateDirectory(folder);
                foreach (var (label, menu) in menus)
                {
                    if (!menu.Visible) throw new InvalidOperationException("Menu invisível: " + label);
                    var rect = Rectangle.Intersect(menu.Bounds, Screen.FromControl(this).Bounds);
                    using var image = new Bitmap(rect.Width, rect.Height);
                    using var graphics = Graphics.FromImage(image);
                    graphics.CopyFromScreen(rect.Location, Point.Empty, rect.Size);
                    image.Save(Path.Combine(folder, name + "-" + label + ".png"), System.Drawing.Imaging.ImageFormat.Png);
                    Log($"{name} · {label} · {rect.Width}×{rect.Height} · material {menu.Tag}");
                    if (name.EndsWith("-baixo", StringComparison.Ordinal))
                        Log("Controles do menu · " + string.Join(", ", menu.Controls.Cast<Control>()
                            .Select(control => $"{control.GetType().Name} {control.Bounds}")));
                }
            }
            async Task ComposerMenu(string name, FluentButton button)
            {
                button.PerformClick();
                await Settle();
                var popup = ToolStripManagerActiveMenu()!;
                Shot(name, ("menu", popup));
                DismissActiveMenu();
            }
            async Task Submenu(string name, ToolStripDropDown menu, int index)
            {
                var item = (ToolStripMenuItem)menu.Items[index];
                item.Select();
                item.ShowDropDown();
                await Settle();
                Shot(name, ("menu", menu), ("submenu", item.DropDown));
                item.HideDropDown();
                menu.Close();
            }

            try
            {
                Log($"Windows {Environment.OSVersion.Version} · {DeviceDpi} DPI · {Screen.AllScreens.Length} monitor(es) · transparência do usuário respeitada.");
                await face.WaitUntilReadyForCheckAsync(ct);
                Log($"Cliente amplo · {ClientSize.Width}×{ClientSize.Height} px.");
                for (var i = 0; i < titleMenu.Items.Count; i++)
                {
                    var menu = (ToolStripMenuItem)titleMenu.Items[i];
                    menu.ShowDropDown();
                    await Settle();
                    Shot("titulo-" + i, ("menu", menu.DropDown));
                    menu.HideDropDown();
                }
                options.Alias = "Alex NIX";
                account.PerformClick();
                await Settle();
                Shot("perfil", ("menu", ToolStripManagerActiveMenu()!));
                await Submenu("perfil-ajuda", ToolStripManagerActiveMenu()!, 6);
                await ComposerMenu("inteligencia", modelPicker);
                foreach (var (width, height, label) in new[] { (1280, 688, "amplo"), (430, 550, "compacto"), (430, 350, "baixo") })
                {
                    LayoutForAmberRetest(width, height);
                    await Settle();
                    await ComposerMenu("sessao-" + label, sessionPicker);
                    foreach (var (index, part) in new[] { (0, "modo"), (1, "permissoes") })
                    {
                        sessionPicker.PerformClick();
                        await Settle();
                        await Submenu(part + "-" + label, ToolStripManagerActiveMenu()!, index);
                    }
                }
                foreach (var (width, label) in new[] { (1280, "amplo"), (430, "compacto") })
                {
                    LayoutForAmberRetest(width, width == 430 ? 550 : 688);
                    foreach (var category in Enum.GetValues<SettingsSection>())
                    {
                        EditSettings(category);
                        await Settle();
                        Shot($"config-{category.ToString().ToLowerInvariant()}-{label}");
                        GoHome();
                    }
                }
                foreach (var height in new[] { 688, 377, 688 })
                {
                    LayoutForAmberRetest(649, height);
                    SetToolsVisible(true);
                    tabs.SelectedIndex = 0;
                    conversationView.ScrollOffset = 0;
                    foreach (var size in new[] { 100, 130 })
                    {
                        face.Configure(new FacePreferences(Size: size), false, options.Glow);
                        await Settle();
                        var caption = $"rosto-ferramentas-{ClientSize.Width}x{ClientSize.Height}-{size}";
                        Shot(caption);
                        await face.CaptureForCheckAsync(Path.Combine(output, caption + "-canvas.png"));
                        var viewport = faceHost.Parent!.Parent!;
                        var faceBox = Box(face);
                        var clip = Box(viewport);
                        Log($"{caption} · início do histórico {conversationView.ScrollOffset == 0} · Canvas {faceBox} · faixa histórica {clip} · área inteira {clip.Contains(faceBox)} · compositor visível {Box(this).Contains(Box(composer))}.");
                    }
                }
                LayoutForAmberRetest(649, 377);
                conversationView.Show([new Message("user", "Mensagem anterior de teste"), new Message("assistant", "Resposta anterior de teste"),
                    new Message("user", "Mensagem atual de teste")], "Teste");
                conversationView.ScrollOffset = 0;
                await Settle();
                Shot("rosto-com-historico-no-inicio");
                Log($"Histórico preenchido · início · posição {conversationView.ScrollOffset}.");
                conversationView.ScrollOffset = faceHost.Top;
                await Settle();
                Shot("rosto-com-historico-apos-rolar");
                var canvas = Box(face);
                var faixa = Box(faceHost.Parent!.Parent!);
                Log($"Histórico preenchido · após rolar · Canvas {canvas} · faixa {faixa} · área inteira {faixa.Contains(canvas)}.");
            }
            catch (Exception error) { Log(error.ToString()); }
            finally { Log("Fim da execução local"); Close(); }
        };
    }
}
#endif
