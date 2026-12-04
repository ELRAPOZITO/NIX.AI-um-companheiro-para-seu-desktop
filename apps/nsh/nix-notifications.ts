export interface NixIncomingNotification {
  readonly key: string;
  readonly packageName: string;
  readonly appName: string;
  readonly title: string;
  readonly text: string;
  readonly postedAt: number;
  readonly secret?: boolean;
}

export interface NixNotificationSummary {
  readonly key: string;
  readonly appName: string;
  readonly display: string;
  readonly spoken: string;
  readonly sensitive: boolean;
  readonly postedAt: number;
}

const SENSITIVE_LATIN_KEYWORDS =
  /\b(?:otp|2fa|mfa|pin|cvv|token|senha|password|passcode|passphrase|autenticador|authenticator|c[oó]digo(?:\s+de\s+(?:verifica[cç][aã]o|seguran[cç]a|acesso|confirma[cç][aã]o))?|verification\s+code|security\s+code|one[- ]time|auth(?:entication)?\s+code)\b/i;

const SENSITIVE_CJK_KEYWORDS = /(?:验证码|校验码|动态码|口令|密码|安全码)/;

const DIGIT_CODE_PATTERN = /\b(?:\d{4,8}|\d{3}[- ]\d{3}|\d{2}[- ]\d{2}[- ]\d{2})\b/;

const SENSITIVE_CODE_CONTEXT =
  /(?:use|digite|enter|code|c[oó]digo|confirm|login|entrar|acesso|n[aã]o\s+compartilhe|do\s+not\s+share|never\s+share|expira\s+em|expires\s+in|请勿泄露|切勿告知)/i;

const cleanSnippet = (value: string, maxLen: number) =>
  value.replace(/\s+/g, " ").trim().slice(0, maxLen);

/**
 * Identifica notificações que provavelmente contêm códigos de verificação (OTP/2FA) ou senhas
 * para evitar expor dados sensíveis no rosto ou em voz alta.
 */
export function isSensitiveNotification(title: string, text: string, secret = false): boolean {
  if (secret) return true;
  const combined = `${title} ${text}`.trim();
  if (!combined) return false;
  if (SENSITIVE_LATIN_KEYWORDS.test(combined) || SENSITIVE_CJK_KEYWORDS.test(combined)) return true;
  if (DIGIT_CODE_PATTERN.test(combined) && SENSITIVE_CODE_CONTEXT.test(combined)) {
    return true;
  }
  return false;
}

export function formatNixNotification(
  raw: NixIncomingNotification,
  locale: string,
): NixNotificationSummary {
  const rawTitle = raw.title || "";
  const rawText = raw.text || "";
  // Avalia sensibilidade ANTES de truncar para que palavras-chave no fim do texto não passem despercebidas
  const sensitive = isSensitiveNotification(rawTitle, rawText, Boolean(raw.secret));
  const appName = cleanSnippet(raw.appName || raw.packageName || "App", 40);
  const title = cleanSnippet(rawTitle, 60);
  const text = cleanSnippet(rawText, 120);
  const lower = locale.toLowerCase();
  const isEn = lower.startsWith("en");
  const isZh = lower.startsWith("zh");

  if (sensitive || (!title && !text)) {
    const display = isEn
      ? `Notification from ${appName}`
      : isZh
        ? `来自 ${appName} 的新通知`
        : `Nova notificação de ${appName}`;
    return {
      key: raw.key,
      appName,
      display,
      spoken: display,
      sensitive,
      postedAt: raw.postedAt,
    };
  }

  const body = title && text && !text.toLowerCase().startsWith(title.toLowerCase())
    ? `${title}: ${text}`
    : text || title;
  const clipped = cleanSnippet(body, 115);
  const display = cleanSnippet(`${appName} · ${clipped}`, 145);
  const spoken = isEn
    ? cleanSnippet(`Notification from ${appName}. ${clipped}`, 160)
    : isZh
      ? cleanSnippet(`${appName} 通知：${clipped}`, 160)
      : cleanSnippet(`Notificação de ${appName}. ${clipped}`, 160);
  return {
    key: raw.key,
    appName,
    display,
    spoken,
    sensitive: false,
    postedAt: raw.postedAt,
  };
}

/**
 * Filtra rajadas e duplicatas de notificações recebidas no modo opt-in de leitura.
 */
export function createNixNotificationFilter(options?: {
  minGapMs?: number;
  dedupeWindowMs?: number;
}) {
  const minGapMs = typeof options?.minGapMs === "number" && Number.isFinite(options.minGapMs)
    ? Math.max(500, options.minGapMs)
    : 4_000;
  const dedupeWindowMs = typeof options?.dedupeWindowMs === "number" && Number.isFinite(options.dedupeWindowMs)
    ? Math.max(1_000, options.dedupeWindowMs)
    : 25_000;

  let lastEmittedAt = -Infinity;
  const recentKeys = new Map<string, number>();
  const recentFingerprints = new Map<string, number>();

  const prune = (nowMs: number) => {
    for (const [k, at] of recentKeys) {
      if (nowMs - at >= dedupeWindowMs) recentKeys.delete(k);
    }
    for (const [f, at] of recentFingerprints) {
      if (nowMs - at >= dedupeWindowMs) recentFingerprints.delete(f);
    }
  };

  return {
    accept(
      raw: NixIncomingNotification,
      nowMs: number,
      locale = "pt-BR",
    ): NixNotificationSummary | undefined {
      if (!Number.isFinite(nowMs) || !raw || typeof raw.packageName !== "string") return undefined;
      if (nowMs < lastEmittedAt) {
        lastEmittedAt = -Infinity;
        recentKeys.clear();
        recentFingerprints.clear();
      }
      prune(nowMs);

      const appName = cleanSnippet(raw.appName || raw.packageName, 40);
      const rawTitle = raw.title || "";
      const rawText = raw.text || "";
      const titleClip = cleanSnippet(rawTitle, 60);
      const textClip = cleanSnippet(rawText, 120);
      if (!appName && !titleClip && !textClip) return undefined;

      const key = raw.key?.trim() || `${raw.packageName}:${raw.postedAt}`;
      const fingerprint = `${raw.packageName}|${titleClip.toLowerCase()}|${textClip.toLowerCase()}`;
      if (recentKeys.has(key) || recentFingerprints.has(fingerprint)) {
        return undefined;
      }
      if (nowMs - lastEmittedAt < minGapMs) {
        return undefined;
      }

      recentKeys.set(key, nowMs);
      recentFingerprints.set(fingerprint, nowMs);
      lastEmittedAt = nowMs;
      return formatNixNotification({ ...raw, key, appName, title: rawTitle, text: rawText }, locale);
    },
    reset() {
      lastEmittedAt = -Infinity;
      recentKeys.clear();
      recentFingerprints.clear();
    },
  };
}
