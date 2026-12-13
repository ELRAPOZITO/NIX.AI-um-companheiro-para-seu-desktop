const text = new TextEncoder();
const idPattern = /^[a-z0-9][a-z0-9_-]{5,63}$/;
const noncePattern = /^[A-Za-z0-9_-]{32,64}$/;
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const decode = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));

async function hmac(secret, purpose) {
  return crypto.subtle.importKey('raw', text.encode(purpose + ':' + secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function sign(secret, purpose, claims) {
  const payload = encode(text.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign('HMAC', await hmac(secret, purpose), text.encode(payload));
  return payload + '.' + encode(new Uint8Array(signature));
}

export async function verify(secret, purpose, token, now) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{10,900}\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [payload, signature] = token.split('.');
  try {
    const valid = await crypto.subtle.verify('HMAC', await hmac(secret, purpose), decode(signature), text.encode(payload));
    if (!valid) return null;
    const data = JSON.parse(new TextDecoder().decode(decode(payload)));
    return data.v === 1 && idPattern.test(data.sub ?? '') && noncePattern.test(data.jti ?? '')
      && Number.isSafeInteger(data.exp) && data.exp > now ? data : null;
  } catch {
    return null;
  }
}

export function nonce() {
  return encode(crypto.getRandomValues(new Uint8Array(32)));
}

export async function digest(value) {
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(value))));
}

export function validVerifier(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function validSubject(value) {
  return typeof value === 'string' && idPattern.test(value);
}
