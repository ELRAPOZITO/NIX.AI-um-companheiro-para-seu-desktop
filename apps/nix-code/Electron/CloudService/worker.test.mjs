import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nonce, sign } from './auth.mjs';
import { serve } from './worker.mjs';
import { fixtureSecret, localLedger } from './fixture.mjs';

const newInvite = sub => sign(fixtureSecret, 'invite-v1', {
  v: 1, sub, jti: nonce(), exp: Math.floor(Date.now() / 1000) + 3600,
});
const make = (path, body, token) => new Request('https://nix.test' + path, {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
});
const prompt = { systemInstruction: { parts: [{ text: 'Fale em português.' }] },
  contents: [{ role: 'user', parts: [{ text: 'Oi, NIX' }] }], tools: [{ dangerous: true }] };

test('convite individual, retomada da ativação, isolamento e cota', async () => {
  const env = { NIX_AUTH_SECRET: fixtureSecret, GEMINI_API_KEY: 'fake-google-key', QUOTAS: localLedger() };
  const invite = await newInvite('pessoa-1');
  const verifier = nonce();
  const registered = await serve(make('/v1/activate', { code: invite, verifier }), env);
  assert.equal(registered.status, 200);
  const { token } = await registered.json();
  assert.ok(token);
  const again = await serve(make('/v1/activate', { code: invite, verifier }), env);
  assert.equal((await again.json()).token, token);
  assert.equal((await serve(make('/v1/activate', { code: invite, verifier: nonce() }), env)).status, 409);
  assert.equal((await serve(make('/v1/chat/stream', prompt, invite), env)).status, 401);
  assert.equal((await serve(make('/v1/chat/stream', prompt, token + 'x'), env)).status, 401);
  assert.equal((await serve(make('/v1/chat/stream', { contents: [] }, token), env)).status, 400);

  let sent = 0;
  const upstream = async (url, options) => {
    sent++;
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse');
    assert.equal(options.headers['x-goog-api-key'], 'fake-google-key');
    assert.equal(options.redirect, 'manual');
    assert.equal(JSON.parse(options.body).tools, undefined);
    return new Response('data: {"candidates":[{"finishReason":"STOP"}]}\n\n',
      { headers: { 'content-type': 'text/event-stream' } });
  };
  const replies = await Promise.all(Array.from({ length: 3 }, () => serve(make('/v1/chat/stream', prompt, token), env, upstream)));
  assert.deepEqual(replies.map(reply => reply.status).sort(), [200, 429, 429]);
  assert.equal(sent, 1);
  assert.match(await replies.find(reply => reply.ok).text(), /finishReason/);
  const other = await serve(make('/v1/activate', { code: await newInvite('pessoa-2'), verifier: nonce() }), env);
  assert.equal((await serve(make('/v1/chat/stream', prompt, (await other.json()).token), env, upstream)).status, 200);
});

test('sem credencial do provedor o serviço fica fechado', async () => {
  const response = await serve(make('/v1/chat/stream', prompt), { NIX_AUTH_SECRET: fixtureSecret });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'not_ready' });
});
