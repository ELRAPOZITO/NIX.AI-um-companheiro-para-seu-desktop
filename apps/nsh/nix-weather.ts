import type { NixScene } from "./nix-interactions";

export interface NixWeatherSnapshot {
  readonly query?: string;
  readonly city: string;
  readonly region?: string;
  readonly country?: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly temperatureC: number;
  readonly apparentC: number;
  readonly weatherCode: number;
  readonly windKmh: number;
  readonly precipitationChance?: number;
  readonly highC?: number;
  readonly lowC?: number;
  readonly isDay: boolean;
  readonly fetchedAt: number;
}

export interface NixWeatherPresentation {
  readonly symbol: string;
  readonly label: string;
  readonly scene: NixScene;
}

type FetchResponseLike = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};
type FetchLike = (input: string, init?: RequestInit) => Promise<FetchResponseLike>;

const GEOCODE_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
export const NIX_WEATHER_CACHE_TTL_MS = 30 * 60_000;

export function normalizeWeatherCity(city: string): string {
  return city.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function weatherMatchesCity(snapshot: NixWeatherSnapshot | null | undefined, city: string): boolean {
  if (!snapshot) return false;
  const target = normalizeWeatherCity(city);
  if (!target) return false;
  if (snapshot.query && normalizeWeatherCity(snapshot.query) === target) return true;
  return normalizeWeatherCity(snapshot.city) === target;
}

export function describeWmoWeather(code: number, isDay: boolean, locale: string): NixWeatherPresentation {
  const lower = locale.toLowerCase();
  const isEn = lower.startsWith("en");
  const isZh = lower.startsWith("zh");
  const pick = (pt: string, en: string, zh: string) => (isEn ? en : isZh ? zh : pt);

  if (code === 0) {
    return {
      symbol: isDay ? "☀" : "🌙",
      label: isDay ? pick("céu limpo", "clear sky", "晴朗") : pick("noite limpa", "clear night", "晴夜"),
      scene: "cheer",
    };
  }
  if (code === 1 || code === 2) {
    return {
      symbol: isDay ? "⛅" : "☁",
      label: pick("parcialmente nublado", "partly cloudy", "多云"),
      scene: "curious_tilt",
    };
  }
  if (code === 3) {
    return { symbol: "☁", label: pick("nublado", "overcast", "阴天"), scene: "curious_tilt" };
  }
  if (code === 45 || code === 48) {
    return { symbol: "🌫", label: pick("neblina", "foggy", "有雾"), scene: "curious_tilt" };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { symbol: "🌧", label: pick("chuva", "rain", "有雨"), scene: "heavy_lids" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { symbol: "❄", label: pick("neve", "snow", "降雪"), scene: "eureka" };
  }
  if (code >= 95 && code <= 99) {
    return { symbol: "⛈", label: pick("tempestade", "thunderstorm", "雷雨"), scene: "sleepy_jolt" };
  }
  return { symbol: isDay ? "⛅" : "☁", label: pick("tempo variável", "variable weather", "天气多变"), scene: "curious_tilt" };
}

export function formatNixWeatherBadge(snapshot: NixWeatherSnapshot, locale: string, compact = false): string {
  const view = describeWmoWeather(snapshot.weatherCode, snapshot.isDay, locale);
  const temp = `${Math.round(snapshot.temperatureC)}°C`;
  return compact ? `${view.symbol} ${temp}` : `${view.symbol} ${temp} · ${snapshot.city}`;
}

export function formatNixWeatherVoiceSummary(snapshot: NixWeatherSnapshot, locale: string): string {
  const view = describeWmoWeather(snapshot.weatherCode, snapshot.isDay, locale);
  const temp = Math.round(snapshot.temperatureC);
  const apparent = Math.round(snapshot.apparentC);
  const lower = locale.toLowerCase();
  const rangePt = snapshot.highC !== undefined && snapshot.lowC !== undefined
    ? `, máxima de ${Math.round(snapshot.highC)}°C e mínima de ${Math.round(snapshot.lowC)}°C`
    : "";
  const rainPt = snapshot.precipitationChance !== undefined
    ? `, chance de chuva ${Math.round(snapshot.precipitationChance)}%`
    : "";
  if (lower.startsWith("en")) {
    const rangeEn = snapshot.highC !== undefined && snapshot.lowC !== undefined
      ? `, high ${Math.round(snapshot.highC)}°C and low ${Math.round(snapshot.lowC)}°C`
      : "";
    const rainEn = snapshot.precipitationChance !== undefined
      ? `, rain chance ${Math.round(snapshot.precipitationChance)}%`
      : "";
    return `In ${snapshot.city} it is ${temp}°C, ${view.label}, feels like ${apparent}°C${rangeEn}${rainEn}.`;
  }
  if (lower.startsWith("zh")) {
    const rangeZh = snapshot.highC !== undefined && snapshot.lowC !== undefined
      ? `，最高 ${Math.round(snapshot.highC)}°C，最低 ${Math.round(snapshot.lowC)}°C`
      : "";
    const rainZh = snapshot.precipitationChance !== undefined
      ? `，降水概率 ${Math.round(snapshot.precipitationChance)}%`
      : "";
    return `${snapshot.city}当前 ${temp}°C，${view.label}，体感 ${apparent}°C${rangeZh}${rainZh}。`;
  }
  return `Em ${snapshot.city} agora faz ${temp}°C, ${view.label}, sensação de ${apparent}°C${rangePt}${rainPt}.`;
}

export function isNixWeatherFresh(
  snapshot: NixWeatherSnapshot | null | undefined,
  nowMs: number,
  ttlMs = NIX_WEATHER_CACHE_TTL_MS,
): boolean {
  if (!snapshot || !Number.isFinite(nowMs) || !Number.isFinite(snapshot.fetchedAt)) return false;
  if (nowMs < snapshot.fetchedAt) return false;
  return nowMs - snapshot.fetchedAt < ttlMs;
}

export function parseNixWeatherCache(raw: string | null | undefined): NixWeatherSnapshot | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<NixWeatherSnapshot> | null;
    if (
      !data ||
      typeof data.city !== "string" ||
      !data.city.trim() ||
      typeof data.latitude !== "number" ||
      !Number.isFinite(data.latitude) ||
      typeof data.longitude !== "number" ||
      !Number.isFinite(data.longitude) ||
      typeof data.temperatureC !== "number" ||
      !Number.isFinite(data.temperatureC) ||
      typeof data.apparentC !== "number" ||
      !Number.isFinite(data.apparentC) ||
      typeof data.weatherCode !== "number" ||
      !Number.isFinite(data.weatherCode) ||
      typeof data.windKmh !== "number" ||
      !Number.isFinite(data.windKmh) ||
      typeof data.isDay !== "boolean" ||
      typeof data.fetchedAt !== "number" ||
      !Number.isFinite(data.fetchedAt)
    ) {
      return null;
    }
    return {
      ...(typeof data.query === "string" && data.query.trim() ? { query: data.query.trim().slice(0, 80) } : {}),
      city: data.city.trim().slice(0, 80),
      ...(typeof data.region === "string" && data.region.trim() ? { region: data.region.trim().slice(0, 80) } : {}),
      ...(typeof data.country === "string" && data.country.trim() ? { country: data.country.trim().slice(0, 80) } : {}),
      latitude: data.latitude,
      longitude: data.longitude,
      temperatureC: data.temperatureC,
      apparentC: data.apparentC,
      weatherCode: data.weatherCode,
      windKmh: data.windKmh,
      ...(typeof data.precipitationChance === "number" && Number.isFinite(data.precipitationChance)
        ? { precipitationChance: data.precipitationChance }
        : {}),
      ...(typeof data.highC === "number" && Number.isFinite(data.highC) ? { highC: data.highC } : {}),
      ...(typeof data.lowC === "number" && Number.isFinite(data.lowC) ? { lowC: data.lowC } : {}),
      isDay: data.isDay,
      fetchedAt: data.fetchedAt,
    };
  } catch {
    return null;
  }
}

async function fetchJson(
  url: string,
  step: "geocode" | "forecast",
  signal: AbortSignal | undefined,
  fetchImpl: FetchLike,
): Promise<unknown> {
  let response: FetchResponseLike;
  try {
    response = await fetchImpl(url, { method: "GET", signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    const cause = error instanceof Error ? error.message : String(error);
    throw new Error(`Clima do NIX [stage=weather.${step} code=ERR_NETWORK]: ${cause}`);
  }
  if (!response.ok) {
    throw new Error(`Clima do NIX [stage=weather.${step} code=ERR_HTTP status=${response.status}]: resposta inválida do serviço de clima.`);
  }
  try {
    return await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    const cause = error instanceof Error ? error.message : String(error);
    throw new Error(`Clima do NIX [stage=weather.${step} code=ERR_INVALID_JSON]: ${cause}`);
  }
}

export async function fetchNixWeather(
  city: string,
  options: {
    locale?: string;
    signal?: AbortSignal;
    fetchImpl?: FetchLike;
    nowMs?: number;
  } = {},
): Promise<NixWeatherSnapshot> {
  const trimmed = city.trim();
  if (!trimmed) {
    throw new Error("Clima do NIX [stage=weather.input code=ERR_EMPTY_CITY]: informe uma cidade para consultar o clima.");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const lang = (options.locale ?? "pt-BR").toLowerCase().startsWith("zh")
    ? "zh"
    : (options.locale ?? "pt-BR").toLowerCase().startsWith("en")
      ? "en"
      : "pt";

  const geoUrl = `${GEOCODE_ENDPOINT}?name=${encodeURIComponent(trimmed)}&count=1&language=${lang}&format=json`;
  const geoPayload = await fetchJson(geoUrl, "geocode", options.signal, fetchImpl) as {
    results?: Array<{
      name?: unknown;
      admin1?: unknown;
      country?: unknown;
      latitude?: unknown;
      longitude?: unknown;
    }>;
  } | null;
  const place = Array.isArray(geoPayload?.results) ? geoPayload.results[0] : undefined;
  if (
    !place ||
    typeof place.name !== "string" ||
    typeof place.latitude !== "number" ||
    !Number.isFinite(place.latitude) ||
    typeof place.longitude !== "number" ||
    !Number.isFinite(place.longitude)
  ) {
    throw new Error(`Clima do NIX [stage=weather.geocode code=ERR_CITY_NOT_FOUND]: cidade não encontrada (${trimmed}).`);
  }

  const forecastUrl =
    `${FORECAST_ENDPOINT}?latitude=${encodeURIComponent(String(place.latitude))}` +
    `&longitude=${encodeURIComponent(String(place.longitude))}` +
    "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day" +
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&timezone=auto&forecast_days=1";
  const forecastPayload = await fetchJson(forecastUrl, "forecast", options.signal, fetchImpl) as {
    current?: {
      temperature_2m?: unknown;
      apparent_temperature?: unknown;
      weather_code?: unknown;
      wind_speed_10m?: unknown;
      is_day?: unknown;
    };
    daily?: {
      temperature_2m_max?: unknown[];
      temperature_2m_min?: unknown[];
      precipitation_probability_max?: unknown[];
    };
  } | null;

  const current = forecastPayload?.current;
  const temperatureC = typeof current?.temperature_2m === "number" && Number.isFinite(current.temperature_2m)
    ? current.temperature_2m
    : undefined;
  const weatherCode = typeof current?.weather_code === "number" && Number.isFinite(current.weather_code)
    ? current.weather_code
    : undefined;
  if (temperatureC === undefined || weatherCode === undefined) {
    throw new Error("Clima do NIX [stage=weather.forecast code=ERR_EMPTY_RESPONSE]: dados atuais de clima indisponíveis.");
  }

  const apparentC = typeof current?.apparent_temperature === "number" && Number.isFinite(current.apparent_temperature)
    ? current.apparent_temperature
    : temperatureC;
  const windKmh = typeof current?.wind_speed_10m === "number" && Number.isFinite(current.wind_speed_10m)
    ? current.wind_speed_10m
    : 0;
  const isDay = current?.is_day === 1 || current?.is_day === true;
  const highRaw = forecastPayload?.daily?.temperature_2m_max?.[0];
  const lowRaw = forecastPayload?.daily?.temperature_2m_min?.[0];
  const rainRaw = forecastPayload?.daily?.precipitation_probability_max?.[0];

  return {
    query: trimmed.slice(0, 80),
    city: place.name.trim().slice(0, 80),
    ...(typeof place.admin1 === "string" && place.admin1.trim() ? { region: place.admin1.trim().slice(0, 80) } : {}),
    ...(typeof place.country === "string" && place.country.trim() ? { country: place.country.trim().slice(0, 80) } : {}),
    latitude: place.latitude,
    longitude: place.longitude,
    temperatureC,
    apparentC,
    weatherCode,
    windKmh,
    ...(typeof rainRaw === "number" && Number.isFinite(rainRaw) ? { precipitationChance: rainRaw } : {}),
    ...(typeof highRaw === "number" && Number.isFinite(highRaw) ? { highC: highRaw } : {}),
    ...(typeof lowRaw === "number" && Number.isFinite(lowRaw) ? { lowC: lowRaw } : {}),
    isDay,
    fetchedAt: options.nowMs ?? Date.now(),
  };
}
