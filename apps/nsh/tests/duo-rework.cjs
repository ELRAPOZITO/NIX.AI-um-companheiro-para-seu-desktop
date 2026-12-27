// Suíte de regressão do rework NIX & Amber (Android Duo).
// Executa com Playwright + Chromium/Chrome sem dependências de rede.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const duoHtml = path.resolve(__dirname, "../duo/index.html");
const url = pathToFileURL(duoHtml).href;
const captureDir = process.env.CAPTURE_DIR ? path.resolve(process.env.CAPTURE_DIR) : null;
if (captureDir) fs.mkdirSync(captureDir, { recursive: true });

async function shot(page, name) {
  if (!captureDir) return;
  await page.waitForTimeout(160);
  await page.screenshot({ path: path.join(captureDir, `${name}.png`) });
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    headless: true,
  });
  const errors = [];

  try {
    // 1) Continuidade do rosto, anatomia, 6 poses, isolamento, segurança e capturas em 390x800
    {
      const page = await browser.newPage({
        viewport: { width: 390, height: 800 },
        offline: true,
        reducedMotion: "no-preference",
        isMobile: true,
        hasTouch: true,
      });
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(`console.error: ${m.text()}`);
      });
      page.setDefaultTimeout(4000);

      await page.addInitScript(() => {
        window.actions = [];
        window.NixMobile = { post: (j) => window.actions.push(JSON.parse(j)) };
      });

      await page.goto(url);
      await page.evaluate(() => {
        duoInsets(0, 28, 0, 18);
        duoReceive({ type: "appInfo", versionName: "1.21.2", versionCode: 62 });
      });

      // Verifica ausência de moldura .phone no modo .device (imersivo)
      const frameCheck = await page.evaluate(() => {
        const root = document.getElementById("nix-welcome");
        const phone = document.querySelector(".na-phone");
        const cs = getComputedStyle(phone);
        const rect = phone.getBoundingClientRect();
        return {
          deviceClass: root.classList.contains("device"),
          borderRadius: cs.borderRadius,
          borderTopWidth: cs.borderTopWidth,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      });
      assert.equal(frameCheck.deviceClass, true, "#nix-welcome precisa estar em modo .device");
      assert.equal(frameCheck.borderRadius, "0px", "sem moldura arredondada no modo imersivo");
      assert.equal(frameCheck.borderTopWidth, "0px", "sem borda de mockup no modo imersivo");
      assert.equal(frameCheck.width, 390);
      assert.equal(frameCheck.height, 800);

      // Verifica branding (zero Nexus/Nyx)
      const htmlText = await page.evaluate(() => document.body.innerText);
      assert.equal(/\b(nexus|nyx)\b/i.test(htmlText), false, "Nome proibido Nexus/Nyx encontrado");
      await shot(page, "00-welcome");

      // Escolhe Amber e começa
      await page.locator('[data-persona="amber"]').click();
      await page.locator('[data-go="begin"]').click();
      await page.waitForTimeout(200);
      await shot(page, "01-home-amber-rose");

      const tapFace = page.locator(".na-face");
      const beforeTap = await tapFace.getAttribute("data-expr");
      const box = await tapFace.boundingBox();
      await page.touchscreen.tap(box.x + box.width/2, box.y + box.height/2);
      assert.notEqual(await tapFace.getAttribute("data-expr"), beforeTap);
      // Salva referências diretas ao único nó DOM do rosto
      await page.evaluate(() => {
        window.__origFace = document.querySelector(".na-face");
        window.__origSvg = document.querySelector(".na-face svg");
        window.__origLeft = document.querySelector(".na-eye-blink-l");
        window.__origRight = document.querySelector(".na-eye-blink-r");
      });

      // Verifica anatomia original da Amber (olhos alados visíveis, retângulos NIX ocultos)
      const amberAnatomy = await page.evaluate(() => {
        const amberEye = getComputedStyle(document.querySelector(".eye-amber")).display;
        const nixEye = getComputedStyle(document.querySelector(".eye-nix")).display;
        return { amberEye, nixEye };
      });
      assert.notEqual(amberAnatomy.amberEye, "none", "Olho alado da Amber precisa estar visível");
      assert.equal(amberAnatomy.nixEye, "none", "Olho retangular do NIX precisa estar oculto na Amber");

      // Verifica respiração contínua avançando e existência de instância única do rosto
      const s0 = await page.evaluate(() => ({
        ...window.__duoFaceState(),
        faceNodes: document.querySelectorAll(".na-face").length,
        svgNodes: document.querySelectorAll(".na-face svg").length,
      }));
      await page.waitForTimeout(260);
      const s1 = await page.evaluate(() => ({
        ...window.__duoFaceState(),
        faceNodes: document.querySelectorAll(".na-face").length,
        svgNodes: document.querySelectorAll(".na-face svg").length,
      }));
      assert(s1.breathTotal > s0.breathTotal, "Respiração contínua deve avançar no tempo");
      assert.equal(s1.faceNodes, 1, "Deve existir exatamente 1 .na-face no DOM");
      assert.equal(s1.svgNodes, 1, "Deve existir exatamente 1 SVG de rosto no DOM");

      // Abre gaveta lateral — rosto permanece o MESMO nó DOM sem reiniciar respiração
      await page.locator('header [data-go="menu"]').click();
      await page.waitForTimeout(450);
      await shot(page, "02-drawer-amber");
      const drawerCheck = await page.evaluate(() => {
        const st = window.__duoFaceState();
        return {
          sameFace: document.querySelector(".na-face") === window.__origFace,
          sameSvg: document.querySelector(".na-face svg") === window.__origSvg,
          drawer: document.querySelector(".na-phone").dataset.drawer,
          faceMode: document.querySelector(".na-phone").dataset.faceMode,
          breathTotal: st.breathTotal,
          faceNodes: document.querySelectorAll(".na-face").length,
        };
      });
      assert.equal(drawerCheck.sameFace, true, "Abrir gaveta não pode recriar .na-face");
      assert.equal(drawerCheck.sameSvg, true, "Abrir gaveta não pode recriar SVG");
      assert.equal(drawerCheck.drawer, "open");
      assert.equal(drawerCheck.faceMode, "drawer");
      assert(drawerCheck.breathTotal > s1.breathTotal, "Fase de respiração não pode resetar na gaveta");

      const lastRows = await page.locator(".na-drawer-scroll .na-drawer-grid button").evaluateAll(
        rows => rows.slice(-3).map(row => row.dataset.go || row.dataset.detail)
      );
      assert.deepEqual(lastRows, ["settings", "help", "about"], "O fim do menu deve rolar junto");

      // Fecha gaveta pelo scrim
      await page.locator("#duo-scrim").click({ position: { x: 375, y: 400 } });
      await page.waitForTimeout(350);
      const afterClose = await page.evaluate(() => ({
        sameSvg: document.querySelector(".na-face svg") === window.__origSvg,
        drawer: document.querySelector(".na-phone").dataset.drawer,
        breathTotal: window.__duoFaceState().breathTotal,
      }));
      assert.equal(afterClose.sameSvg, true, "Fechar gaveta não pode recriar SVG");
      assert.equal(afterClose.drawer, "closed");
      assert(afterClose.breathTotal > drawerCheck.breathTotal, "Respiração deve continuar sem salto");

      // Abre Expressões e testa as 6 poses obrigatórias + ancoragem do rosto único
      await page.locator('nav [data-go="faces"]').click();
      await page.waitForTimeout(350);
      const poses = ["neutra", "feliz", "piscada", "timida", "risada", "curiosa"];
      for (const pName of poses) {
        await page.locator(`[data-pose="${pName}"]`).click();
        await page.waitForTimeout(180);
        const poseCheck = await page.evaluate((expected) => {
          const face = document.querySelector(".na-face");
          const anchor = document.querySelector("#faces-stage-anchor");
          const fRect = face.getBoundingClientRect();
          const aRect = anchor.getBoundingClientRect();
          return {
            sameSvg: document.querySelector(".na-face svg") === window.__origSvg,
            expr: face.dataset.expr,
            intersectsAnchor:
              fRect.right > aRect.left &&
              fRect.left < aRect.right &&
              fRect.bottom > aRect.top &&
              fRect.top < aRect.bottom,
          };
        }, pName);
        assert.equal(poseCheck.sameSvg, true, `Pose ${pName} não pode recriar SVG`);
        assert.equal(poseCheck.expr, pName);
        assert.equal(poseCheck.intersectsAnchor, true, `Rosto deve estar ancorado no palco em ${pName}`);
        await shot(page, `03-amber-pose-${pName}`);
      }

      // Desliga Expressões automáticas e garante que respiração NÃO congela
      await page.locator("#auto-expr-toggle").click();
      const autoOffA = await page.evaluate(() => ({
        pressed: document.querySelector("#auto-expr-toggle").getAttribute("aria-pressed"),
        phase: window.__duoFaceState().breathTotal,
      }));
      assert.equal(autoOffA.pressed, "false");
      await page.waitForTimeout(260);
      const autoOffB = await page.evaluate(() => window.__duoFaceState().breathTotal);
      assert(autoOffB > autoOffA.phase, "Desligar expressões automáticas não pode congelar respiração");
      // Liga de volta
      await page.locator("#auto-expr-toggle").click();

      // Volta para Home e confirma que a pose escolhida ("curiosa") permanece aplicada
      await page.evaluate(() => duoReceive({ type: "back" }));
      await page.waitForTimeout(250);
      const homePose = await page.evaluate(() => ({
        expr: document.querySelector(".na-face").dataset.expr,
        sameSvg: document.querySelector(".na-face svg") === window.__origSvg,
      }));
      assert.equal(homePose.expr, "curiosa", "Voltar para Home deve preservar a pose selecionada");
      assert.equal(homePose.sameSvg, true);
      // Restaura neutra para capturas limpas
      await page.locator('nav [data-go="faces"]').click();
      await page.locator('[data-pose="neutra"]').click();
      await page.evaluate(() => duoReceive({ type: "back" }));
      await page.waitForTimeout(200);

      // Configurações: preservação do rosto em segundo plano + tema + topo + brilho + tamanho + cor
      await page.locator('header [data-go="settings"]').click();
      await page.waitForTimeout(350);
      await shot(page, "04-settings-rose");

      const settingsState = await page.evaluate(() => ({
        sameSvg: document.querySelector(".na-face svg") === window.__origSvg,
        mode: document.querySelector(".na-phone").dataset.faceMode,
        opacity: getComputedStyle(document.querySelector(".na-face-layer")).opacity,
      }));
      assert.equal(settingsState.sameSvg, true, "Configurações deve reutilizar o mesmo SVG");
      assert.equal(settingsState.mode, "bg");
      assert.equal(settingsState.opacity, "0", "O rosto não deve sobrepor as preferências");

      // Altera Tema -> Dourado, Topo -> Transparente, Brilho -> 44, Tamanho -> 78, Cor -> #f0a850
      await page.locator('[data-palette="gold"]').click();
      await page.locator("#settings-adv-toggle").click();
      await page.locator('[data-header-mode="transparent"]').click();
      await page.locator("#na-glow").fill("44");
      await page.locator("#na-glow").dispatchEvent("input");
      await page.locator("#na-size").fill("78");
      await page.locator("#na-size").dispatchEvent("input");
      await page.locator('[data-tint="#f0a850"]').click();
      await page.waitForTimeout(220);
      await shot(page, "05-settings-gold");

      const settingsLive = await page.evaluate(() => {
        const phone = document.querySelector(".na-phone");
        return {
          sameSvg: document.querySelector(".na-face svg") === window.__origSvg,
          theme: phone.dataset.theme,
          header: phone.dataset.header,
          glow: document.querySelector("#val-glow").textContent,
          size: document.querySelector("#val-size").textContent,
          tint: document.querySelector("#val-tint").textContent,
        };
      });
      assert.equal(settingsLive.sameSvg, true, "Trocar aparência não pode recriar o SVG");
      assert.equal(settingsLive.theme, "gold");
      assert.equal(settingsLive.header, "transparent");
      assert.equal(settingsLive.glow, "44%");
      assert.equal(settingsLive.size, "78%");
      assert.equal(settingsLive.tint, "#F0A850");

      // Volta para Home em Dourado e captura
      await page.evaluate(() => duoReceive({ type: "back" }));
      await page.waitForTimeout(250);
      await shot(page, "06-home-amber-gold");

      // Conversa Amber + isolamento de rascunho/mensagens
      await page.locator('nav [data-go="chat"]').click();
      await page.waitForTimeout(200);
      await page.fill("#chat-form input", "Oi Amber, organize meu dia");
      await page.locator("#chat-submit").click();
      const lastAsk = await page.evaluate(() => window.actions.at(-1));
      assert.equal(lastAsk.action, "local");
      await page.evaluate((id) => {
        duoReceive({
          type: "answer",
          id,
          text: "Com certeza! Vamos priorizar suas tarefas com calma.",
        });
      }, lastAsk.id);
      await page.fill("#chat-form input", "Rascunho exclusivo da Amber");
      await shot(page, "07-chat-amber");
      await page.evaluate(() => duoReceive({ type: "back" }));

      // Minha casa — estado vazio honesto (zero dispositivos falsos)
      await page.locator('nav [data-go="house"]').click();
      await page.waitForTimeout(200);
      const emptyHouse = await page.locator("#house-empty").isVisible();
      assert.equal(emptyHouse, true, "Minha casa deve exibir estado vazio real sem dispositivos falsos");
      await shot(page, "08-house-empty");

      // Simula retorno real do host com dispositivos de demonstração/integração
      await page.evaluate(() => {
        duoReceive({
          type: "homeStatus",
          mode: "simulation",
          configured: true,
          healthy: true,
          totalAppliances: 4,
          activeAppliances: 2,
          appliances: [
            { id: "d1", name: "Luz da sala", room: "Sala", icon: "light", isOn: true, controllable: true, entityId: "light.sala", domain: "light" },
            { id: "d2", name: "TV da sala", room: "Sala", icon: "tv", isOn: true, controllable: true, entityId: "media_player.tv", domain: "media_player" },
            { id: "d3", name: "Abajur", room: "Quarto", icon: "light", isOn: false, controllable: true, entityId: "light.abajur", domain: "light" },
            { id: "d4", name: "Ventilador", room: "Quarto", icon: "fan", isOn: false, controllable: true, entityId: "fan.quarto", domain: "fan" },
          ],
        });
        duoReceive({ type: "weather", available: true, tempC: 23, city: "São Paulo" });
      });
      await page.waitForTimeout(180);
      await shot(page, "09-house-devices");
      // Toca em um dispositivo e verifica que envia homeToggle real ao host
      await page.locator('.na-dev-card').first().click();
      const homeToggleAct = await page.evaluate(() => window.actions.at(-1));
      assert.equal(homeToggleAct.action, "homeToggle");
      assert.equal(homeToggleAct.entityId, "light.sala");
      await page.evaluate(() => duoReceive({ type: "back" }));

      // Inteligência — Local vs Ultra + segurança da chave NVIDIA
      await page.locator('header [data-go="engine"]').click();
      await page.waitForTimeout(200);
      await page.evaluate(() => {
        duoReceive({
          type: "model",
          name: "Modelo local pronto neste aparelho.",
          modelName: "Qwen2.5-3B-Q4.gguf",
          hasModel: true,
          resident: true,
          backend: "NPU Hexagon",
          contextUsed: null,
          contextLimit: null,
        });
      });
      // Garante que barra de uso na gaveta fica oculta sem medição real
      assert.equal(await page.locator("#drawer-meter").isHidden(), true, "Não deve mostrar % inventada de uso sem medição real");
      await shot(page, "10-engine-local");

      // Testa chave NVIDIA mascarada e nunca persistida em localStorage
      await page.locator('[data-engine="Ultra"]').click();
      await page.waitForTimeout(140);
      assert.equal(await page.locator("#nvidia-key-box").isVisible(), true, "Caixa da chave NVIDIA deve abrir ao selecionar Ultra sem chave");
      assert.equal(await page.locator("#nvidia-key-input").getAttribute("type"), "password");
      await page.fill("#nvidia-key-input", "nvapi-TestSecretToken1234567890abcdef");
      await page.locator('[data-do="saveKey"]').click();
      const storedRaw = await page.evaluate(() => localStorage.getItem("nix.duo.v1") || "");
      assert.equal(storedRaw.includes("nvapi-"), false, "Chave NVIDIA JAMAIS pode ir para localStorage");
      assert.equal(await page.locator("#nvidia-key-input").inputValue(), "", "Campo da chave deve ser limpo após enviar");
      await page.evaluate(() => {
        duoReceive({ type: "nvidiaKey", configured: true, saved: true, message: "Chave salva no Android Keystore." });
      });
      await page.locator('[data-engine="Ultra"]').click();
      await page.evaluate(() => {
        duoReceive({ type: "ultraReady", configured: true });
      });
      await page.waitForTimeout(180);
      assert.equal(await page.locator('[data-engine="Ultra"]').getAttribute("aria-pressed"), "true", "Ultra deve ficar ativo após confirmação do host");
      await shot(page, "11-engine-ultra");
      await page.evaluate(() => duoReceive({ type: "back" }));

      // Troca para NIX e verifica isolamento + anatomia retangular
      await page.locator(".na-brand").click();
      await page.waitForFunction(()=>document.querySelector(".na-brand b").innerText==="NIX");
      assert.equal(await page.locator(".na-welcome").isVisible(),false);
      await page.waitForTimeout(250);
      await shot(page, "12-home-nix-lilas");

      const nixCheck = await page.evaluate(() => ({
        sameSvg: document.querySelector(".na-face svg") === window.__origSvg,
        amberEye: getComputedStyle(document.querySelector(".eye-amber")).display,
        nixEye: getComputedStyle(document.querySelector(".eye-nix")).display,
        brand: document.querySelector(".na-brand b").innerText,
      }));
      assert.equal(nixCheck.sameSvg, true, "Trocar Amber -> NIX não pode recriar o SVG");
      assert.equal(nixCheck.amberEye, "none", "Olho alado da Amber deve ocultar no NIX");
      assert.notEqual(nixCheck.nixEye, "none", "Olho vertical do NIX deve estar visível");
      assert.equal(nixCheck.brand, "NIX");

      // Abre gaveta do NIX
      await page.locator('header [data-go="menu"]').click();
      await page.waitForTimeout(420);
      await shot(page, "13-drawer-nix");
      await page.locator("#duo-scrim").click({ position: { x: 375, y: 400 } });
      await page.waitForTimeout(280);

      // Conversa do NIX: NÃO deve ver mensagens nem rascunho da Amber!
      await page.locator('nav [data-go="chat"]').click();
      await page.waitForTimeout(200);
      const nixThread = await page.locator(".na-thread").innerText();
      const nixDraft = await page.locator("#chat-form input").inputValue();
      assert.equal(nixThread.includes("organize meu dia"), false, "Histórico da Amber vazou para o NIX!");
      assert.equal(nixDraft, "", "Rascunho da Amber vazou para o NIX!");
      await shot(page, "14-chat-nix");
      await page.evaluate(() => duoReceive({ type: "back" }));

      // Expressão Feliz do NIX para validação visual
      await page.locator('nav [data-go="faces"]').click();
      await page.locator('[data-pose="feliz"]').click();
      await page.waitForTimeout(200);
      await shot(page, "15-nix-pose-feliz");
      await page.evaluate(() => duoReceive({ type: "back" }));

      // Testa persistência após reload
      await page.reload();
      await page.waitForTimeout(220);
      const persisted = await page.evaluate(() => {
        const phone = document.querySelector(".na-phone");
        return {
          brand: document.querySelector(".na-brand b").innerText,
          header: phone.dataset.header,
        };
      });
      assert.equal(persisted.brand, "NIX");
      assert.equal(persisted.header, "transparent");

      await page.close();
    }

    // 2) Migração segura de payload legado v1.21.1 + Touch targets >= 48px + Landscape
    {
      const page = await browser.newPage({
        viewport: { width: 854, height: 393 },
        offline: true,
        reducedMotion: "reduce",
        isMobile: true,
        hasTouch: true,
      });
      page.on("pageerror", (e) => errors.push(`legacy pageerror: ${e.message}`));
      await page.addInitScript(() => {
        window.actions = [];
        window.NixMobile = { post: (j) => window.actions.push(JSON.parse(j)) };
        localStorage.setItem(
          "nix.duo.v1",
          JSON.stringify({
            confirmed: "amber",
            agent: "amber",
            theme: "gold",
            engine: "Local",
            profiles: { amber: { tint: "#f0a850", glow: 55, size: 88 }, ai: { tint: "#277aff", glow: 42, size: 100, blue: true } },
            conversations: { amber: [{ who: "mine", text: "Mensagem legada" }], ai: [] },
          }),
        );
      });
      await page.goto(url);
      await page.evaluate(() => duoInsets(0, 12, 24, 12));
      await page.waitForTimeout(220);
      const migrated = await page.evaluate(() => ({
        brand: document.querySelector(".na-brand b").innerText,
        theme: document.querySelector(".na-phone").dataset.theme,
        header: document.querySelector(".na-phone").dataset.header,
        size: document.querySelector("#val-size").textContent,
      }));
      assert.equal(migrated.brand, "Amber");
      assert.equal(migrated.theme, "gold");
      assert.equal(migrated.header, "gradient");
      assert.equal(migrated.size, "88%");
      await shot(page, "16-landscape-amber-gold");

      // Verifica área mínima de toque (>= 48px) nos botões principais da Home
      const touchIssues = await page.evaluate(() => {
        const sels = ['header [data-go="menu"]', 'header [data-go="settings"]', 'nav [data-go="chat"]', 'nav [data-go="voice"]', 'nav [data-go="faces"]'];
        const bad = [];
        for (const s of sels) {
          const r = document.querySelector(s).getBoundingClientRect();
          if (Math.round(r.width) < 48 || Math.round(r.height) < 48) {
            bad.push([s, Math.round(r.width), Math.round(r.height)]);
          }
        }
        return bad;
      });
      assert.deepEqual(touchIssues, [], `Controles principais abaixo de 48px: ${JSON.stringify(touchIssues)}`);
      await page.close();
    }

    assert.deepEqual(errors, [], `Erros de runtime/console encontrados: ${errors.join("; ")}`);
    console.log("ALL DUO REWORK REGRESSION TESTS PASSED.");
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err.stack || err);
  process.exitCode = 1;
});
