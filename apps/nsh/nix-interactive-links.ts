/**
 * NIX Interactive Links — Parser seguro de URLs HTTP/HTTPS, links Markdown e seção de fontes.
 *
 * Segurança:
 * - Permite SOMENTE esquemas `http:` e `https:` para links externos clicáveis.
 * - Bloqueia rigorosamente `javascript:`, `file:`, `intent:`, `data:`, `vbscript:`, `content:`, etc.
 * - Nunca interpreta nem executa HTML/script arbitrário gerado por modelos.
 * - Protege respostas em streaming: não converte URL incompleta no final da linha em link quebrado.
 */

export const NIX_LINK_COLOR = "#97D3FF";

export type MessageTextSegment =
  | { readonly kind: "text"; readonly text: string }
  | {
      readonly kind: "link";
      readonly label: string;
      readonly url: string;
      readonly domain: string;
      readonly isMarkdown: boolean;
    };

export interface ParsedSourceItem {
  readonly title: string;
  readonly url: string;
  readonly domain: string;
}

export interface ParsedRichMessage {
  readonly bodyLines: readonly (readonly MessageTextSegment[])[];
  readonly sourcesHeading: string | null;
  readonly sources: readonly ParsedSourceItem[];
}

const BLOCKED_SCHEMES = /^(?:javascript|file|intent|data|vbscript|content|blob|about|chrome|android-app):/i;

/**
 * Valida uma URL externa para clique pelo usuário.
 * Aceita apenas HTTP e HTTPS válidos com hostname legítimo.
 */
export function validateClickableUrl(
  rawUrl: string,
): { readonly ok: true; readonly url: string; readonly domain: string } | { readonly ok: false; readonly reason: string } {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, reason: "URL vazia ou excessivamente longa." };
  }
  if (/[\u0000-\u001F\u007F\s]/.test(trimmed)) {
    return { ok: false, reason: "URL contém caracteres de controle ou espaços." };
  }
  if (BLOCKED_SCHEMES.test(trimmed)) {
    return { ok: false, reason: "Esquema de URL bloqueado por segurança." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "Formato de URL inválido." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, reason: `Esquema '${parsed.protocol}' não permitido.` };
  }
  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    return { ok: false, reason: "Domínio inválido." };
  }
  return {
    ok: true,
    url: parsed.toString(),
    domain: parsed.hostname.replace(/^www\./i, ""),
  };
}

function trimTrailingPunctuation(raw: string): { readonly url: string; readonly trailing: string } {
  let url = raw;
  let trailing = "";
  while (url.length > 0) {
    const last = url[url.length - 1];
    if (/[.,;:!?'"\]>]/.test(last)) {
      trailing = last + trailing;
      url = url.slice(0, -1);
      continue;
    }
    if (last === ")") {
      const opens = (url.match(/\(/g) ?? []).length;
      const closes = (url.match(/\)/g) ?? []).length;
      if (closes > opens) {
        trailing = ")" + trailing;
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return { url, trailing };
}

/**
 * Quebra uma linha de texto em segmentos seguros de texto comum e links clicáveis
 * (Markdown `[Título](https://...)` e URLs HTTP/HTTPS diretas).
 * Em `streaming: true`, evita linkar URLs possivelmente incompletas no fim exato do texto.
 */
export function parseLineIntoSegments(
  line: string,
  options: { readonly streaming?: boolean; readonly isLastLine?: boolean } = {},
): readonly MessageTextSegment[] {
  if (!line) return [{ kind: "text", text: "" }];

  const segments: MessageTextSegment[] = [];
  // Combina links Markdown [label](url) e URLs soltas http(s)://...
  const tokenRegex = /\[([^\]\n]{1,140})\]\(([^\s)\n]{4,2048})\)|(https?:\/\/[^\s<>()[\]"`']+)/gi;

  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    const matchStart = match.index;
    const fullMatch = match[0];
    const matchEnd = matchStart + fullMatch.length;

    // Durante streaming, não converte uma URL colada ao fim exato da última linha (pode ainda estar chegando!)
    if (options.streaming && options.isLastLine && matchEnd === line.length && !match[1]) {
      break;
    }

    if (matchStart > cursor) {
      segments.push({ kind: "text", text: line.slice(cursor, matchStart) });
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      // Link Markdown: [Título](url)
      const label = match[1].trim();
      const rawUrl = match[2].trim();
      const valid = validateClickableUrl(rawUrl);
      if (valid.ok && label) {
        segments.push({
          kind: "link",
          label,
          url: valid.url,
          domain: valid.domain,
          isMarkdown: true,
        });
      } else {
        // Esquema bloqueado (ex.: javascript:, file:, data:) permanece texto inerte!
        segments.push({ kind: "text", text: label || fullMatch });
      }
      cursor = matchEnd;
    } else if (match[3] !== undefined) {
      // URL direta http(s)://...
      const { url: candidate, trailing } = trimTrailingPunctuation(match[3]);
      const valid = validateClickableUrl(candidate);
      if (valid.ok) {
        segments.push({
          kind: "link",
          label: candidate,
          url: valid.url,
          domain: valid.domain,
          isMarkdown: false,
        });
        if (trailing) {
          segments.push({ kind: "text", text: trailing });
        }
      } else {
        segments.push({ kind: "text", text: fullMatch });
      }
      cursor = matchEnd;
    }
  }

  if (cursor < line.length) {
    segments.push({ kind: "text", text: line.slice(cursor) });
  }

  return segments.length > 0 ? segments : [{ kind: "text", text: line }];
}

/**
 * Separa o corpo da mensagem da seção estruturada "Fontes consultadas (...):"
 * para exibir fontes compactas com título, domínio e link clicável.
 */
export function parseRichMessage(
  rawText: string,
  options: { readonly streaming?: boolean } = {},
): ParsedRichMessage {
  const text = (rawText ?? "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");

  let sourcesStartIdx = -1;
  let sourcesHeading: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^Fontes consultadas(?:\s*\([^)]*\))?:/i.test(trimmed)) {
      sourcesStartIdx = i;
      sourcesHeading = trimmed.replace(/:$/, "");
      break;
    }
  }

  const bodyRawLines = sourcesStartIdx >= 0 ? lines.slice(0, sourcesStartIdx) : lines;
  while (bodyRawLines.length > 1 && bodyRawLines[bodyRawLines.length - 1].trim() === "") {
    bodyRawLines.pop();
  }

  const bodyLines = bodyRawLines.map((line, idx) =>
    parseLineIntoSegments(line, {
      streaming: options.streaming,
      isLastLine: sourcesStartIdx < 0 && idx === bodyRawLines.length - 1,
    }),
  );

  const sources: ParsedSourceItem[] = [];
  if (sourcesStartIdx >= 0) {
    const seen = new Set<string>();
    for (let i = sourcesStartIdx + 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      // Formatos suportados: "1. Título — https://..." ou "- [Título](https://...)" ou "https://..."
      const md = /\[([^\]\n]{1,140})\]\(([^\s)\n]{4,2048})\)/.exec(line);
      if (md) {
        const valid = validateClickableUrl(md[2]);
        if (valid.ok && !seen.has(valid.url)) {
          seen.add(valid.url);
          sources.push({ title: md[1].trim(), url: valid.url, domain: valid.domain });
        }
        continue;
      }
      const dash = /^(?:\d+\.\s*|[-*•]\s*)?(.+?)\s+[—–-]\s+(https?:\/\/\S+)$/.exec(line);
      if (dash) {
        const { url } = trimTrailingPunctuation(dash[2]);
        const valid = validateClickableUrl(url);
        if (valid.ok && !seen.has(valid.url)) {
          seen.add(valid.url);
          sources.push({ title: dash[1].trim(), url: valid.url, domain: valid.domain });
        }
        continue;
      }
      const bare = /(https?:\/\/\S+)/.exec(line);
      if (bare) {
        const { url } = trimTrailingPunctuation(bare[1]);
        const valid = validateClickableUrl(url);
        if (valid.ok && !seen.has(valid.url)) {
          seen.add(valid.url);
          sources.push({ title: valid.domain, url: valid.url, domain: valid.domain });
        }
      }
    }
  }

  return {
    bodyLines,
    sourcesHeading: sources.length > 0 ? sourcesHeading : null,
    sources,
  };
}
