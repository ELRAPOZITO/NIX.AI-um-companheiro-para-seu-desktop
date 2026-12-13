import { nonce, sign, validSubject } from './auth.mjs';

const subject = process.argv[2];
if (!validSubject(subject)) throw new Error('Use um identificador de 6 a 64 caracteres, sem nome ou e-mail.');
let input = '';
for await (const chunk of process.stdin) input += chunk;
const secret = input.trim();
if (!/^[A-Fa-f0-9]{64}$/.test(secret)) throw new Error('Segredo de assinatura inválido.');
process.stdout.write(await sign(secret, 'invite-v1', {
  v: 1, sub: subject, jti: nonce(), exp: Math.floor(Date.now() / 1000) + 86_400,
}));
