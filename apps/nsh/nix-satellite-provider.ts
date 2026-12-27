/**
 * Módulo 4 — Modo Satélite (Provedor Remoto Opcional via LAN Wi-Fi)
 *
 * Permite que celulares Android antigos ou econômicos rodem apenas:
 *   Wake Word (Sherpa-ONNX) + Rosto Reativo (Amber/NIX) + Voice Pack (.ogg) + Fast Path
 * delegando perguntas complexas ao NIX & Amber rodando no PC Windows na mesma rede Wi-Fi
 * via `ws://` ou `http://` (descoberta mDNS `_nix-amber._tcp.` ou IP local manual).
 *
 * Regras de segurança e privacidade:
 * - Restrito estritamente a IPs privados RFC1918, loopback ou domínios `.local` (zero vazamento externo);
 * - Fallback transparente para `llama.cpp` local (NixNora) se o PC Windows estiver offline;
 * - Licença GNU GPL-3.0-only, zero telemetria.
 */

import { isPrivateLanUrl } from "./nix-fast-path";
import type { VoicePackCharacter } from "./nix-voicepack-manager";

export type SatelliteMode = "off" | "prefer_lan" | "satellite_only";
export type SatelliteTransport = "http" | "ws";

export interface SatelliteConfig {
  readonly mode: SatelliteMode;
  readonly transport: SatelliteTransport;
  /** Ex.: "http://192.168.1.25:3939" ou "ws://nix-pc.local:3939/ws/satellite" */
  readonly endpointUrl: string;
  /** Token opcional pareado localmente entre o celular e o PC Windows. */
  readonly lanToken: string;
  readonly modelId: string;
  readonly connectTimeoutMs: number;
  readonly autoDiscoverMdns: boolean;
}

export interface DiscoveredLanHost {
  readonly serviceName: string;
  readonly host: string;
  readonly port: number;
  readonly transport: SatelliteTransport;
  readonly url: string;
  readonly latencyMs?: number;
}

export interface SatelliteChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

export interface SatelliteTurnRequest {
  readonly requestId: string;
  readonly character: VoicePackCharacter;
  readonly prompt: string;
  readonly systemPrompt: string;
  readonly history: readonly SatelliteChatMessage[];
  readonly maxTokens?: number;
  readonly temperature?: number;
}

export interface SatelliteTurnResponse {
  readonly ok: boolean;
  readonly text: string;
  readonly model?: string;
  readonly expression?: string;
  readonly latencyMs: number;
  readonly source: "lan_satellite" | "local_fallback" | "error";
  readonly error?: string;
}

export interface SatelliteTransportBridge {
  sendChat(
    endpoint: string,
    payload: Record<string, unknown>,
    options: {
      readonly transport: SatelliteTransport;
      readonly token?: string;
      readonly timeoutMs: number;
      readonly onToken?: (delta: string) => void;
    },
  ): Promise<{ readonly ok: boolean; readonly text: string; readonly model?: string; readonly expression?: string; readonly error?: string }>;
}

export const SATELLITE_MDNS_SERVICE_TYPE = "_nix-amber._tcp.";
export const DEFAULT_SATELLITE_PORT = 3939;

export const DEFAULT_SATELLITE_CONFIG: SatelliteConfig = {
  mode: "off",
  transport: "http",
  endpointUrl: "",
  lanToken: "",
  modelId: "nix-amber-desktop",
  connectTimeoutMs: 4500,
  autoDiscoverMdns: true,
};

export function sanitizeSatelliteConfig(raw?: Partial<SatelliteConfig> | null): SatelliteConfig {
  const s = raw && typeof raw === "object" ? raw : {};
  const mode: SatelliteMode =
    s.mode === "prefer_lan" || s.mode === "satellite_only" ? s.mode : "off";
  const transport: SatelliteTransport = s.transport === "ws" ? "ws" : "http";
  const endpointRaw = typeof s.endpointUrl === "string" ? s.endpointUrl.trim() : "";
  const normalizedUrl = normalizeSatelliteEndpoint(endpointRaw, transport);
  const timeout =
    typeof s.connectTimeoutMs === "number" && Number.isFinite(s.connectTimeoutMs)
      ? Math.max(1500, Math.min(20000, Math.round(s.connectTimeoutMs)))
      : DEFAULT_SATELLITE_CONFIG.connectTimeoutMs;

  return {
    mode,
    transport,
    endpointUrl: normalizedUrl ?? "",
    lanToken: typeof s.lanToken === "string" ? s.lanToken.trim().slice(0, 128) : "",
    modelId: typeof s.modelId === "string" && s.modelId.trim() ? s.modelId.trim().slice(0, 96) : "nix-amber-desktop",
    connectTimeoutMs: timeout,
    autoDiscoverMdns: typeof s.autoDiscoverMdns === "boolean" ? s.autoDiscoverMdns : true,
  };
}

/**
 * Normaliza entrada amigável de IP/host local ("192.168.1.25", "192.168.1.25:3939",
 * "nix-pc.local", "ws://192.168.1.25:3939/ws") e rejeita qualquer host fora da LAN privada.
 */
export function normalizeSatelliteEndpoint(
  raw: string,
  preferredTransport: SatelliteTransport = "http",
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (!/^[a-z]+:\/\//i.test(candidate)) {
    const scheme = preferredTransport === "ws" ? "ws://" : "http://";
    const hasPort = /:\d+(?:\/|$)/.test(candidate);
    candidate = hasPort ? `${scheme}${candidate}` : `${scheme}${candidate}:${DEFAULT_SATELLITE_PORT}`;
  }
  if (!isPrivateLanUrl(candidate)) return null;
  try {
    const u = new URL(candidate);
    return u.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function resolveSatelliteChatUrl(config: SatelliteConfig): string | null {
  const base = normalizeSatelliteEndpoint(config.endpointUrl, config.transport);
  if (!base) return null;
  if (config.transport === "ws" || base.startsWith("ws://") || base.startsWith("wss://")) {
    return base.includes("/ws") ? base : `${base}/ws/satellite`;
  }
  if (base.endsWith("/v1/chat/completions") || base.endsWith("/api/satellite/chat")) {
    return base;
  }
  return base.endsWith("/v1") ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
}

export function buildSatelliteChatPayload(
  config: SatelliteConfig,
  req: SatelliteTurnRequest,
): Record<string, unknown> {
  return {
    model: config.modelId || "nix-amber-desktop",
    stream: true,
    temperature: req.temperature ?? 0.35,
    max_tokens: req.maxTokens ?? 320,
    nix_character: req.character,
    request_id: req.requestId,
    messages: [
      { role: "system", content: req.systemPrompt },
      ...req.history,
      { role: "user", content: req.prompt },
    ],
  };
}

/** Interpreta uma linha SSE OpenAI (`data: {...}`) ou frame JSON de WebSocket do NIX Desktop. */
export function parseSatelliteStreamLine(
  line: string,
): { readonly delta?: string; readonly expression?: string; readonly done?: boolean; readonly model?: string } {
  const clean = line.trim();
  if (!clean) return {};
  const body = clean.startsWith("data:") ? clean.slice(5).trim() : clean;
  if (!body) return {};
  if (body === "[DONE]") return { done: true };
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    if (parsed.done === true) {
      return {
        done: true,
        expression: typeof parsed.expression === "string" ? parsed.expression : undefined,
        model: typeof parsed.model === "string" ? parsed.model : undefined,
      };
    }
    if (typeof parsed.delta === "string") {
      return {
        delta: parsed.delta,
        expression: typeof parsed.expression === "string" ? parsed.expression : undefined,
      };
    }
    const choices = parsed.choices;
    if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
      const c0 = choices[0] as Record<string, unknown>;
      const deltaObj = c0.delta as Record<string, unknown> | undefined;
      const msgObj = c0.message as Record<string, unknown> | undefined;
      const content =
        typeof deltaObj?.content === "string"
          ? deltaObj.content
          : typeof msgObj?.content === "string"
            ? msgObj.content
            : undefined;
      return {
        delta: content,
        done: c0.finish_reason === "stop" || c0.finish_reason === "length",
        model: typeof parsed.model === "string" ? parsed.model : undefined,
      };
    }
  } catch {
    // Ignora linhas SSE não-JSON (comentários keep-alive)
  }
  return {};
}

/**
 * Orquestra inferência no PC Windows via LAN com fallback limpo para `llama.cpp` local.
 */
export class NixSatelliteProvider {
  private config: SatelliteConfig;
  private readonly bridge: SatelliteTransportBridge;

  constructor(config: Partial<SatelliteConfig>, bridge: SatelliteTransportBridge) {
    this.config = sanitizeSatelliteConfig(config);
    this.bridge = bridge;
  }

  updateConfig(next: Partial<SatelliteConfig>): SatelliteConfig {
    this.config = sanitizeSatelliteConfig({ ...this.config, ...next });
    return this.config;
  }

  getConfig(): SatelliteConfig {
    return this.config;
  }

  isConfigured(): boolean {
    return this.config.mode !== "off" && resolveSatelliteChatUrl(this.config) !== null;
  }

  async runTurn(
    req: SatelliteTurnRequest,
    options?: {
      readonly onToken?: (delta: string) => void;
      readonly fallbackLocal?: () => Promise<string>;
    },
  ): Promise<SatelliteTurnResponse> {
    const started = Date.now();
    const url = resolveSatelliteChatUrl(this.config);
    if (this.config.mode === "off" || !url) {
      if (options?.fallbackLocal) {
        const text = await options.fallbackLocal();
        return { ok: true, text, latencyMs: Date.now() - started, source: "local_fallback" };
      }
      return {
        ok: false,
        text: "",
        latencyMs: Date.now() - started,
        source: "error",
        error: "Modo Satélite LAN não configurado.",
      };
    }

    const payload = buildSatelliteChatPayload(this.config, req);
    try {
      const res = await this.bridge.sendChat(url, payload, {
        transport: this.config.transport,
        token: this.config.lanToken || undefined,
        timeoutMs: this.config.connectTimeoutMs,
        onToken: options?.onToken,
      });
      if (res.ok && res.text.trim()) {
        return {
          ok: true,
          text: res.text.trim(),
          model: res.model,
          expression: res.expression,
          latencyMs: Date.now() - started,
          source: "lan_satellite",
        };
      }
      throw new Error(res.error || "PC Windows na rede local não respondeu.");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (this.config.mode === "prefer_lan" && options?.fallbackLocal) {
        const localText = await options.fallbackLocal();
        return {
          ok: true,
          text: localText,
          latencyMs: Date.now() - started,
          source: "local_fallback",
        };
      }
      return {
        ok: false,
        text: "",
        latencyMs: Date.now() - started,
        source: "error",
        error: `Satélite LAN indisponível (${detail}). Verifique se o NIX está aberto no PC Windows na mesma rede Wi-Fi.`,
      };
    }
  }
}
