export type NixGoogleHomeDeviceKind = "light" | "plug" | "display" | "device";

export interface NixGoogleHomeDevice {
  readonly id: string;
  readonly name: string;
  readonly room: string;
  readonly home: string;
  readonly kind: NixGoogleHomeDeviceKind;
  readonly canToggle: boolean;
  readonly isOn?: boolean;
}

export type NixGoogleHomePhase = "idle" | "devices" | "permission" | "unsupported" | "error";

export type NixGoogleHomeResult =
  | {
      readonly phase: "devices";
      readonly devices: readonly NixGoogleHomeDevice[];
      readonly reqId?: string;
      readonly controlledId?: string;
      readonly isOn?: boolean;
      readonly verified?: boolean;
    }
  | { readonly phase: "permission" | "unsupported"; readonly reqId?: string }
  | { readonly phase: "error"; readonly error: string; readonly reqId?: string };

export interface NixGoogleHomeRequest {
  readonly reqId: string;
  readonly email: string;
  readonly grant: boolean;
  readonly action?: "list" | "grant" | "control";
  readonly deviceId?: string;
  readonly turnOn?: boolean;
}

export type NixGoogleHomeMatch =
  | { readonly kind: "matched"; readonly device: NixGoogleHomeDevice }
  | { readonly kind: "ambiguous"; readonly candidates: readonly NixGoogleHomeDevice[] }
  | { readonly kind: "not_found" };

function normalizeHomeTerm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .trim();
}

export function normalizeNixGoogleHomeDevices(raw: unknown): NixGoogleHomeDevice[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const devices: NixGoogleHomeDevice[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const rawKind = typeof item.kind === "string" ? item.kind : "device";
    const kind: NixGoogleHomeDeviceKind =
      rawKind === "light" || rawKind === "plug" || rawKind === "display" ? rawKind : "device";
    const room = typeof item.room === "string" ? item.room.trim() : "";
    const home = typeof item.home === "string" ? item.home.trim() : "";
    const canToggle = item.canToggle === true;
    const isOn = typeof item.isOn === "boolean" ? item.isOn : undefined;
    devices.push({
      id,
      name,
      room,
      home,
      kind,
      canToggle,
      ...(isOn !== undefined ? { isOn } : {}),
    });
  }
  return devices.sort((a, b) => a.name.localeCompare(b.name));
}

export function matchNixGoogleHomeDevice(
  devices: readonly NixGoogleHomeDevice[],
  query: string,
  room?: string,
): NixGoogleHomeMatch {
  const needle = normalizeHomeTerm(query);
  if (!needle) return { kind: "not_found" };
  const roomNeedle = normalizeHomeTerm(room ?? "");
  const scoped = roomNeedle
    ? devices.filter((device) => normalizeHomeTerm(device.room).includes(roomNeedle))
    : devices;
  const pool = scoped.length > 0 ? scoped : devices;

  const exact = pool.filter((device) => normalizeHomeTerm(device.name) === needle);
  if (exact.length === 1) return { kind: "matched", device: exact[0] };
  if (exact.length > 1) return { kind: "ambiguous", candidates: exact };

  const partial = pool.filter((device) => {
    const label = normalizeHomeTerm(`${device.name} ${device.room}`);
    return label.includes(needle) || needle.includes(normalizeHomeTerm(device.name));
  });
  if (partial.length === 1) return { kind: "matched", device: partial[0] };
  if (partial.length > 1) return { kind: "ambiguous", candidates: partial };
  return { kind: "not_found" };
}

export function formatNixGoogleHomeSummary(
  devices: readonly NixGoogleHomeDevice[],
  locale: string,
): string {
  if (devices.length === 0) {
    if (locale === "en-US") return "Google Home linked with 0 shared devices.";
    if (locale === "zh-CN") return "Google Home 已连接，但未共享设备。";
    return "Google Home vinculado sem dispositivos compartilhados.";
  }
  const names = devices.slice(0, 8).map((device) => {
    const loc = device.room ? ` (${device.room})` : "";
    const state = device.isOn === true
      ? (locale === "en-US" ? " on" : locale === "zh-CN" ? " 已开启" : " ligado")
      : device.isOn === false
        ? (locale === "en-US" ? " off" : locale === "zh-CN" ? " 已关闭" : " desligado")
        : "";
    return `${device.name}${loc}${state}`;
  }).join(", ");
  if (locale === "en-US") return `Google Home linked (${devices.length} devices): ${names}`;
  if (locale === "zh-CN") return `Google Home 已连接（${devices.length} 台设备）：${names}`;
  return `Google Home vinculado (${devices.length} dispositivos): ${names}`;
}
