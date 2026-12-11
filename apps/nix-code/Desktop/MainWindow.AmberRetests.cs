#if DEBUG
using System.Runtime.InteropServices;

namespace NixCode;

internal sealed partial class MainWindow
{
    internal void EnableAmberRetests(string output)
    {
        Load += (_, _) => LayoutForAmberRetest(1280, 690);
        Shown += async (_, _) =>
        {
            Directory.CreateDirectory(output);
            var report = Path.Combine(output, "correcoes-windows.txt");
            using var deadline = new CancellationTokenSource(TimeSpan.FromMinutes(2));
            var ct = deadline.Token;

            void Log(string value) => File.AppendAllText(report, value + Environment.NewLine);
            Task Settle() => Task.Delay(220, ct);
            async Task Check(string name, Func<Task> action)
            {
                try { await action(); Log(name + " · PASSOU"); }
                catch (Exception error) { Log(name + " · FALHOU · " + error.Message); }
                finally { DismissActiveMenu(); }
            }

            async Task Press(string key)
            {
                Require(Form.ActiveForm == this, "janela do ensaio em primeiro plano");
                SendKeys.SendWait(key);
                await Settle();
            }

            async Task Click(Point point)
            {
                Require(Form.ActiveForm == this, "janela do ensaio em primeiro plano");
                Cursor.Position = point;
                MouseEvent(0x0002, 0, 0, 0, UIntPtr.Zero);
                MouseEvent(0x0004, 0, 0, 0, UIntPtr.Zero);
                await Settle();
            }

            static Point Center(Rectangle bounds) => new(bounds.Left + bounds.Width / 2, bounds.Top + bounds.Height / 2);
            static bool FullyShown(ToolStripDropDown menu, ToolStripItem item)
            {
                var display = menu.DisplayRectangle;
                return item.Bounds.Top >= display.Top && item.Bounds.Bottom <= display.Bottom;
            }
            Rectangle LocationOf(Control control) => control.RectangleToScreen(control.ClientRectangle);

            async Task<(ToolStripDropDown Menu, ToolStripMenuItem Permissions)> OpenSession(bool mouse)
            {
                sessionPicker.Focus();
                if (mouse) await Click(Center(LocationOf(sessionPicker)));
                else await Press("{DOWN}");
                var menu = ToolStripManagerActiveMenu() ?? throw new InvalidOperationException("Menu Sessão não abriu.");
                Require(menu.Visible, "Sessão visível");
                var item = (ToolStripMenuItem)menu.Items[1];
                if (mouse) await Click(menu.PointToScreen(Center(item.Bounds)));
                else
                {
                    item.Select();
                    await Press("{RIGHT}");
                }
                Require(item.DropDown.Visible, "Permissões visível");
                return (menu, item);
            }

            async Task CheckGlow(string name)
            {
                await face.WaitUntilReadyForCheckAsync(ct);
                await Settle();
                var bounds = LocationOf(face);
                var path = Path.Combine(output, name + ".png");
                CaptureAmberWindow(output, name);
                Require(File.Exists(path), "captura da janela");
                var client = LocationOf(this);
                bounds.Offset(-client.X, -client.Y);
                using var bitmap = new Bitmap(path);
                var edge = bounds.Right - Ui(25);
                var y = bounds.Bottom;
                var distance = 0;
                var samples = 0;
                for (var x = edge - Ui(42); x <= edge; x += Ui(7))
                {
                    if (x < 1 || x >= bitmap.Width || y < 1 || y >= bitmap.Height) continue;
                    var inside = bitmap.GetPixel(x, y - 1);
                    var outside = bitmap.GetPixel(x, y);
                    distance += Math.Abs(inside.R - outside.R) + Math.Abs(inside.G - outside.G) + Math.Abs(inside.B - outside.B);
                    samples++;
                }

                Require(samples > 0, "aresta inferior do Canvas dentro da área visível");
                var average = (double)distance / samples;
                Log($"{name} · Canvas {bounds} · diferença RGB média na borda inferior: {average:F2}");
                Require(average <= 6, "continuidade do fundo no limite inferior");
                var canvasPath = Path.Combine(output, name + "-canvas.png");
                await face.CaptureForCheckAsync(canvasPath);
                using var canvas = new Bitmap(canvasPath);
                var left = canvas.Width;
                var top = canvas.Height;
                var right = -1;
                var bottom = -1;
                for (var py = 0; py < canvas.Height; py++)
                for (var px = 0; px < canvas.Width; px++)
                {
                    // Alfa de 3% filtra a cauda quase imperceptível do halo.
                    if (canvas.GetPixel(px, py).A < 8) continue;
                    left = Math.Min(left, px);
                    top = Math.Min(top, py);
                    right = Math.Max(right, px);
                    bottom = Math.Max(bottom, py);
                }
                var margins = new[] { left, top, canvas.Width - right - 1, canvas.Height - bottom - 1 };
                Log($"{name} · margens do halo (esq./sup./dir./inf.): {string.Join("/", margins)} px.");
                Require(right >= 0 && margins.Min() >= Ui(2), "rosto e halo visível dentro do Canvas");
            }

            try
            {
                Log($"Windows {Environment.OSVersion.Version} · DPI {DeviceDpi} · {Screen.AllScreens.Length} monitor(es) · área {Screen.FromControl(this).WorkingArea.Size}");
                await Check("AMBER-UI-002 · abertura a frio", () => CheckGlow("01-abertura"));
                await Check("AMBER-UI-002 · retorno pela casinha", async () =>
                {
                    EditSettings(SettingsSection.Appearance);
                    await Settle();
                    GoHome();
                    await CheckGlow("02-retorno");
                });
                await Check("AMBER-UI-002 · histórico no início, ferramentas abertas e rosto em 130%", async () =>
                {
                    LayoutForAmberRetest(1280, 690);
                    conversationView.Show([new Message("user", "Histórico de teste"), new Message("assistant", "Resposta de teste"),
                        new Message("user", "Turno atual")], "Teste");
                    conversationView.ScrollOffset = 0;
                    SetToolsVisible(true);
                    face.Configure(new FacePreferences(Size: 130), false, options.Glow);
                    await CheckGlow("03-halo-130");
                    foreach (var (stage, name) in new[] { (Stage.Online, "pesquisa"), (Stage.Verifying, "execucao"), (Stage.Planning, "thinking") })
                    {
                        face.Present(new(stage, "Estado acionado pelo diagnóstico"));
                        await CheckGlow("04-halo-130-" + name);
                    }
                    face.Present(new(Stage.Idle, "Pronto"));
                    face.Configure(options.Appearance, options.ReducedMotion, options.Glow);
                    SetToolsVisible(false);
                    NewChat();
                });

                foreach (var (width, height) in new[] { (1280, 700), (430, 550) })
                foreach (var mouse in new[] { false, true })
                {
                    await Check($"AMBER-UI-001 · {width}×{height} · abertura por {(mouse ? "mouse" : "teclado")}", async () =>
                    {
                        LayoutForAmberRetest(width, height);
                        await Settle();
                        var (menu, permissions) = await OpenSession(mouse);
                        var drop = permissions.DropDown;
                        if (width == 430)
                        {
                            Require(ComposerMenuArea().Contains(menu.Bounds) && ComposerMenuArea().Contains(drop.Bounds), "menu e submenu acima do compositor");
                            var visible = drop.Items.Cast<ToolStripItem>().Count(item => FullyShown(drop, item));
                            Log($"Permissões em {width}×{height} · {visible}/{drop.Items.Count} opções inteiras · {drop.Size}");
                            Log($"Visível {drop.DisplayRectangle}; itens {string.Join(", ", drop.Items.Cast<ToolStripItem>().Select(item => item.Bounds))}");
                            CaptureAmberWindow(output, "05-permissoes-compacto");
                        }
                        await Press("{ESC}");
                        Require(menu.Visible && !drop.Visible && permissions.Selected, "primeiro Escape retorna à linha Permissões");
                        await Press("{TAB}");
                        Require(menu.Visible && !permissions.Selected, "Tab avança no menu");
                        await Press("+{TAB}");
                        Require(menu.Visible && permissions.Selected, "Shift+Tab volta à linha Permissões");
                        await Press("{ESC}");
                        Require(!menu.Visible && sessionPicker.Focused && sessionPicker.AccessibilityObject.State.HasFlag(AccessibleStates.Focused),
                            "segundo Escape retorna o foco ao botão Sessão");
                        CaptureAmberWindow(output, "06-foco-sessao-" + width);
                        await OpenSession(mouse);
                        await Click(Center(LocationOf(taskInput)));
                        Require(!menu.Visible && taskInput.Focused, "clique externo transfere foco ao editor");
                    });
                }

                await Check("AMBER-UI-003 · quatro permissões em 430×550", async () =>
                {
                    LayoutForAmberRetest(430, 550);
                    await Settle();
                    var (_, permissions) = await OpenSession(false);
                    Require(permissions.DropDownItems.Cast<ToolStripItem>().All(item => FullyShown(permissions.DropDown, item)),
                        "quatro opções visíveis em Permissões");
                });

                await Check("AMBER-UI-003 · End e Escape em 430×350", async () =>
                {
                    LayoutForAmberRetest(430, 350);
                    await Settle();
                    var (menu, permissions) = await OpenSession(false);
                    await Press("{END}");
                    var target = permissions.DropDownItems[^1];
                    Log($"End · seleção {target.Selected} · última opção {target.Bounds} · área {permissions.DropDown.DisplayRectangle}");
                    CaptureAmberWindow(output, "07-permissoes-430x350-end");
                    Require(target.Selected && FullyShown(permissions.DropDown, target), "End seleciona e revela a última opção");
                    await Press("{ESC}");
                    Require(menu.Visible && permissions.Selected, "Escape volta à linha Permissões");
                    await Press("{ESC}");
                    Require(sessionPicker.Focused, "Escape volta a Sessão");
                });

                await Check("Polimento · rolagem de Sessão com mouse em 430×350", async () =>
                {
                    LayoutForAmberRetest(430, 350);
                    await Click(Center(LocationOf(sessionPicker)));
                    var menu = ToolStripManagerActiveMenu()!;
                    var down = menu.Controls.OfType<Label>().Single(button => button.Visible &&
                        button.Top > menu.Height / 2 && button.Enabled);
                    var top = menu.Items[0].Bounds.Top;
                    await Click(Center(LocationOf(down)));
                    Require(menu.Visible && menu.Items[0].Bounds.Top < top, "botão nativo rolou o menu para baixo");
                    var up = menu.Controls.OfType<Label>().Single(button => button.Visible && button.Top < menu.Height / 2 && button.Enabled);
                    await Click(Center(LocationOf(up)));
                    Require(menu.Items[0].Bounds.Top == top, "botão nativo voltou ao início");
                });
                await Check("AMBER-UI-003 · Arquivo", async () =>
                {
                    LayoutForAmberRetest(1280, 690);
                    await Press("%a");
                    var file = (ToolStripMenuItem)titleMenu.Items[0];
                    Require(file.DropDown.Visible && file.DropDown.Renderer != titleMenu.Renderer,
                        "Arquivo usa o renderizador de Glass quando aberto pela barra");
                    Log($"Arquivo · largura {file.DropDown.Width} px · material {file.DropDown.Tag}");
                    CaptureAmberWindow(output, "11-arquivo");
                    await Press("{ESC}");
                });

                foreach (var width in new[] { 1280, 430 })
                    await Check($"AMBER-UI-004 · Aparência em {width} DIP", async () =>
                    {
                        LayoutForAmberRetest(width, width == 430 ? 550 : 690);
                        EditSettings(SettingsSection.Appearance);
                        await Settle();
                        var settings = settingsView!;
                        Log(settings.CheckAppearanceAlignment());
                        CaptureAmberWindow(output, "08-aparencia-" + width);
                        Require(settings.FocusAppearanceStepper(), "stepper alcançável");
                        await Settle();
                        CaptureAmberWindow(output, "09-aparencia-foco-" + width);
                        Require(settings.RevealAppearancePalette(), "paleta alcançável com rolagem");
                        await Settle();
                        CaptureAmberWindow(output, "10-aparencia-paleta-" + width);
                        GoHome();
                    });
            }
            finally
            {
                Log("Fim da execução local");
                Close();
            }
        };
    }

    private void LayoutForAmberRetest(int width, int height)
    {
        var screen = Screen.FromControl(this).WorkingArea;
        ClientSize = new Size(Math.Min(Ui(width), screen.Width - Ui(16)), Math.Min(Ui(height), screen.Height - Ui(16)));
        Location = new Point(screen.Left + (screen.Width - Width) / 2, screen.Top + (screen.Height - Height) / 2);
        PerformLayout();
    }

    [DllImport("user32.dll", EntryPoint = "mouse_event")]
    private static extern void MouseEvent(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
}
#endif
