import { digest, sign, validVerifier, verify } from './auth.mjs';

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse';
const pacific = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const json = (body, status = 200) => Response.json(body, { status, headers });
const failure = (code, status) => json({ error: code }, status);
const SESSION_SECONDS = 180 * 24 * 60 * 60;

async function readObject(request, limit) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return null;
  if (Number(request.headers.get('content-length')) > limit || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let value = '';
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > limit) { await reader.cancel(); return null; }
      value += decoder.decode(part.value, { stream: true });
    }
    const parsed = JSON.parse(value + decoder.decode());
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function chatPayload(body) {
  if (!Array.isArray(body?.contents) || body.contents.length < 1 || body.contents.length > 20) return null;
  const system = body.systemInstruction?.parts;
  if (!Array.isArray(system) || system.length !== 1 || typeof system[0]?.text !== 'string' || system[0].text.length > 3000)
    return null;
  let length = 0;
  const contents = [];
  for (const message of body.contents) {
    if (!message || !['user', 'model'].includes(message.role) || !Array.isArray(message.parts) || message.parts.length !== 1)
      return null;
    const value = message.parts[0]?.text;
    if (typeof value !== 'string' || !value.trim() || value.length > 12_000) return null;
    length += value.length;
    contents.push({ role: message.role, parts: [{ text: value }] });
  }
  if (contents.at(-1).role !== 'user' || length > 20_000) return null;
  return {
    systemInstruction: { parts: [{ text: system[0].text }] },
    contents, generationConfig: { maxOutputTokens: 1536 },
  };
}

function askLedger(env, path, body) {
  const ledger = env.QUOTAS.get(env.QUOTAS.idFromName('nix-v1'));
  return ledger.fetch('https://ledger.internal/' + path, {
    method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
  });
}

export async function serve(request, env, upstream = (url, init) => globalThis.fetch(url, init)) {
  const path = new URL(request.url).pathname;
  const secret = env.NIX_AUTH_SECRET;
  const ready = typeof secret === 'string' && secret.length >= 43 && Boolean(env.GEMINI_API_KEY);
  if (path === '/health' && request.method === 'GET')
    return ready ? json({ status: 'ready', model: 'gemini-3.5-flash-lite' }) : failure('not_ready', 503);
  if (!['/v1/activate', '/v1/chat/stream'].includes(path)) return failure('not_found', 404);
  if (request.method !== 'POST') return failure('method_not_allowed', 405);
  if (!ready) return failure('not_ready', 503);

  const now = Math.floor(Date.now() / 1000);
  if (path === '/v1/activate') {
    const activation = await readObject(request, 2048);
    const invitation = await verify(secret, 'invite-v1', activation?.code, now);
    if (!invitation || !validVerifier(activation.verifier)) return failure('invalid_invite', 401);
    const verifierHash = await digest(activation.verifier);
    const registration = await askLedger(env, 'activate', {
      id: invitation.jti, verifierHash, now, expiry: invitation.exp, sessionExpiry: now + SESSION_SECONDS,
    });
    if (!registration.ok) return registration.status === 409 ? failure('invite_used', 409) : failure('unavailable', 503);
    const { expiresAt } = await registration.json();
    const token = await sign(secret, 'session-v1', { v: 1, sub: invitation.sub, jti: invitation.jti, exp: expiresAt });
    return json({ token, expiresAt });
  }

  const bearer = request.headers.get('authorization') ?? '';
  const session = bearer.startsWith('Bearer ') ? await verify(secret, 'session-v1', bearer.slice(7), now) : null;
  if (!session) return failure('authentication_required', 401);
  const payload = chatPayload(await readObject(request, 96_000));
  if (!payload) return failure('invalid_chat', 400);
  const admitted = await askLedger(env, 'reserve', { person: await digest(session.sub), now });
  if (!admitted.ok) {
    if (admitted.status === 429)
      return json({ error: 'usage_limit', period: (await admitted.json()).period }, 429);
    return failure('unavailable', 503);
  }

  let response;
  try {
    response = await upstream(GOOGLE, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(45_000),
      headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const cause = /illegal invocation/i.test(message) ? 'runtime_binding'
      : /dns|resolve|lookup/i.test(message) ? 'dns'
      : /abort|timeout/i.test(message) ? 'aborted'
      : /network|connect|socket|fetch failed/i.test(message) ? 'connection' : 'runtime';
    return json({ error: 'google_unreachable', cause }, 503);
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 429) return failure('google_limit', 429);
    return json({ error: 'google_request_failed', upstreamStatus: response.status }, 502);
  }
  if (!response.headers.get('content-type')?.startsWith('text/event-stream')) {
    await response.body?.cancel().catch(() => {});
    return failure('google_invalid_stream', 502);
  }
  return new Response(response.body, { headers: { ...headers, 'content-type': 'text/event-stream; charset=utf-8' } });
}

export function takeQuota(sql, person, now, limits) {
  const day = pacific.format(new Date(now * 1000));
  const minute = Math.floor(now / 60);
  const rules = [
    ['minute', 'm:all:' + minute, limits.minute, (minute + 1) * 60],
    ['minute', 'm:' + person + ':' + minute, limits.personMinute, (minute + 1) * 60],
    ['day', 'd:all:' + day, limits.day, now + 172_800],
    ['day', 'd:' + person + ':' + day, limits.personDay, now + 172_800],
  ];
  for (const [period, key, limit] of rules) {
    const hits = sql.exec('SELECT hits FROM counts WHERE id = ?', key).toArray()[0]?.hits ?? 0;
    if (hits >= limit) return period;
  }
  for (const [, key, , expires] of rules) {
    sql.exec('INSERT INTO counts VALUES (?, 1, ?) ON CONFLICT(id) DO UPDATE SET hits = hits + 1', key, expires);
  }
  return null;
}

function bounded(value, standard, maximum) {
  const result = Number(value);
  return Number.isInteger(result) && result >= 1 && result <= maximum ? result : standard;
}

export class NixQuotas {
  constructor(ctx, env) {
    this.state = ctx.storage;
    this.sql = ctx.storage.sql;
    this.limits = {
      minute: bounded(env.NIX_RPM, 4, 30), day: bounded(env.NIX_RPD, 20, 100),
      personMinute: bounded(env.NIX_PERSON_RPM, 2, 10), personDay: bounded(env.NIX_PERSON_RPD, 8, 100),
    };
    this.sql.exec('CREATE TABLE IF NOT EXISTS counts (id TEXT PRIMARY KEY, hits INTEGER, expires INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS invitations (id TEXT PRIMARY KEY, verifier TEXT, expires INTEGER, session_expiry INTEGER)');
  }

  async fetch(request) {
    const body = await request.json();
    const path = new URL(request.url).pathname;
    return this.state.transactionSync(() => {
      this.sql.exec('DELETE FROM counts WHERE expires <= ?', body.now);
      this.sql.exec('DELETE FROM invitations WHERE expires <= ?', body.now);
      if (path === '/activate') {
        const previous = this.sql.exec('SELECT verifier, session_expiry FROM invitations WHERE id = ?', body.id).toArray()[0];
        if (previous && previous.verifier !== body.verifierHash) return failure('invite_used', 409);
        if (!previous) this.sql.exec('INSERT INTO invitations VALUES (?, ?, ?, ?)',
          body.id, body.verifierHash, body.expiry, body.sessionExpiry);
        return json({ expiresAt: previous?.session_expiry ?? body.sessionExpiry });
      }
      const period = takeQuota(this.sql, body.person, body.now, this.limits);
      return period ? json({ period }, 429) : json({ allowed: true });
    });
  }
}

export default {
  async fetch(request, env) {
    try { return await serve(request, env); }
    catch { return failure('unavailable', 503); }
  },
};
