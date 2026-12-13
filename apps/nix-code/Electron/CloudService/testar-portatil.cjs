const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { app, safeStorage } = require('electron');

const [dist, profile, resultPath] = process.argv.slice(-3);
const invite = process.env.NIX_TEST_INVITE;
const send = process.env.NIX_TEST_ACTIVATION_ONLY !== '1' && (Boolean(invite) || process.env.NIX_TEST_SEND === '1');
delete process.env.NIX_TEST_INVITE;
process.env.NIX_ELECTRON_PROFILE = profile;

async function check(window) {
  const run = code => window.webContents.executeJavaScript(code);
  const until = async (code, name) => {
    for (let index = 0; index < 240; index++) {
      const result = await run(code);
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve, 125));
    }
    throw new Error('Estado não encontrado: ' + name);
  };
  if (invite) {
    await run('document.querySelector("#chat-model").click()');
    await until('Boolean(document.querySelector("[data-model-id=nix-cloud]"))', 'opção Gemini pelo NIX');
    await run('document.querySelector("[data-model-id=nix-cloud]").click()');
    assert.equal(await run('document.querySelector("#gemini-key").type'), 'password');
    await run('document.querySelector("#gemini-key").value=' + JSON.stringify(invite)
      + '; document.querySelector("#gemini-form").requestSubmit()');
  }
  const model = await until(`(() => {
    const error = document.querySelector("#gemini-error");
    if (!error.hidden) return { error: error.textContent };
    return document.querySelector("#chat-model-label").textContent.includes("· NIX") && { ready: true };
  })()`, 'modelo NIX ativo');
  assert.ok(model.ready, model.error);
  const settings = JSON.parse(fs.readFileSync(join(profile, 'chat-model.json'), 'utf8'));
  assert.equal(settings.provider, 'nix-cloud');
  assert.equal(settings.geminiSecret, undefined);
  assert.ok(settings.nixCloud.secret);
  assert.ok(!settings.nixCloud.secret.includes('.'));
  if (process.env.NIX_TEST_DIAGNOSE === '1') {
    const { origin } = JSON.parse(fs.readFileSync(join(dist, 'nix-cloud-origin.json'), 'utf8'));
    const token = safeStorage.decryptString(Buffer.from(settings.nixCloud.secret, 'base64'));
    const response = await fetch(origin + '/v1/chat/stream', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: 'Responda de forma concisa.' }] },
        contents: [{ role: 'user', parts: [{ text: 'Responda somente OK.' }] }] }),
    });
    if (response.ok) {
      await response.body?.cancel();
      return { http: response.status, eventStream: response.headers.get('content-type')?.startsWith('text/event-stream') };
    }
    const error = await response.json().catch(() => ({}));
    return { http: response.status, error: /^[a-z_]+$/.test(error.error ?? '') ? error.error : undefined,
      cause: /^[a-z_]+$/.test(error.cause ?? '') ? error.cause : undefined,
      upstreamStatus: Number.isInteger(error.upstreamStatus) ? error.upstreamStatus : undefined };
  }
  if (!send) return { ativado: Boolean(invite), perfilReconectado: !invite, modelo: 'Gemini 3.5 Flash-Lite · NIX' };

  await run(`
    const input = document.querySelector('#draft');
    input.value = 'Responda só com estas duas palavras: Oi NIX';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#chat-send').click();
  `);
  const reply = await until(`(() => {
    const log = document.querySelector("#transcript");
    if (log.getAttribute("aria-busy") !== "false") return "";
    const reply = document.querySelector(".chat-message.assistant p");
    const status = document.querySelector("#chat-notice");
    if (!reply && !status.hidden) return { error: status.textContent };
    return reply?.textContent.trim() && { text: reply.textContent.trim() };
  })()`, 'resposta completa do Gemini');
  assert.ok(reply.text, reply.error);
  return { ativado: true, streaming: true, texto: reply.text };
}

app.once('browser-window-created', (_, window) => {
  window.webContents.once('did-finish-load', () => {
    check(window).then(result => {
      fs.writeFileSync(resultPath, JSON.stringify(result));
      app.exit(0);
    }, error => {
      fs.writeFileSync(resultPath, JSON.stringify({ erro: error.message }));
      app.exit(1);
    });
  });
});
require(join(dist, 'main.js'));
