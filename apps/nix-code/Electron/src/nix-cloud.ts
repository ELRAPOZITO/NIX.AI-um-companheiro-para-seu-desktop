import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function isNixTicket(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{10,900}\.[A-Za-z0-9_-]{43}$/.test(value);
}

export function nixCloudOrigin(): string {
  try {
    const developerOrigin = process.env.NIX_CLOUD_DEV_ORIGIN ?? '';
    if (developerOrigin) {
      const value = new URL(developerOrigin);
      if (value.origin === developerOrigin && value.protocol === 'http:' && value.hostname === '127.0.0.1')
        return value.origin;
    }
    const config = JSON.parse(readFileSync(join(__dirname, 'nix-cloud-origin.json'), 'utf8'));
    const value = new URL(config.origin);
    if (value.origin === config.origin && value.protocol === 'https:' && !value.port
      && value.hostname.endsWith('.workers.dev')) return value.origin;
  } catch { /* A instalação pode ser usada com modelos locais ou Gemini direto. */ }
  return '';
}

export async function activateNixCloud(origin: string, code: string, verifier: string) {
  const reply = await fetch(origin + '/v1/activate', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, verifier }),
  });
  if (reply.status === 401) throw new Error('O convite é inválido ou venceu.');
  if (reply.status === 409) throw new Error('Esse convite já foi ativado em outro dispositivo.');
  if (!reply.ok) throw new Error('O serviço NIX Cloud ainda não está disponível.');
  const result = await reply.json();
  if (!isNixTicket(result?.token) || !Number.isSafeInteger(result?.expiresAt)
    || result.expiresAt <= Date.now() / 1000) throw new Error('O serviço retornou uma sessão inválida.');
  return { token: result.token, expiresAt: result.expiresAt as number };
}
