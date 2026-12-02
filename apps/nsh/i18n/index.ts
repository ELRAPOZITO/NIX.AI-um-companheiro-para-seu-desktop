import "@formatjs/intl-locale/polyfill.js";
import "@formatjs/intl-pluralrules/polyfill.js";
import "@formatjs/intl-pluralrules/locale-data/en.js";
import "@formatjs/intl-pluralrules/locale-data/pt.js";
import "@formatjs/intl-pluralrules/locale-data/zh.js";
import i18next from "i18next";
import { pluginsEn, pluginsZh } from "./plugins-catalog";
import { extraEn, extraZh } from "./extra-catalog";
import { en, zh } from "./catalog";
import { runtimeEn, runtimeZh } from "./runtime-catalog";
import { extraPt, pluginsPt, pt, runtimePt } from "./pt-BR";
import { geminiEn, geminiPt, geminiZh } from "./gemini-catalog";

export type AppLocale = "pt-BR" | "zh-CN" | "en-US";
export type LanguagePreference = "system" | AppLocale;
export type MessageKey = keyof typeof zh | keyof typeof runtimeZh | keyof typeof extraZh | keyof typeof pluginsZh | keyof typeof geminiEn | "taskCount";

export function resolveLocale(preference: LanguagePreference, systemLocale: string): AppLocale {
  if (preference !== "system") return preference;
  if (/^en(?:[-_]|$)/i.test(systemLocale)) return "en-US";
  if (/^zh(?:[-_]|$)/i.test(systemLocale)) return "zh-CN";
  return "pt-BR";
}

const engine = i18next.createInstance();
void engine.init({
  initAsync: false,
  lng: "pt-BR",
  fallbackLng: { "pt-BR": ["en-US"], default: ["zh-CN"] },
  resources: {
    "pt-BR": { translation: { ...pt, ...runtimePt, ...extraPt, ...pluginsPt, ...geminiPt } },
    "zh-CN": { translation: { ...zh, ...runtimeZh, ...extraZh, ...pluginsZh, ...geminiZh } },
    "en-US": { translation: { ...en, ...runtimeEn, ...extraEn, ...pluginsEn, ...geminiEn } },
  },
  interpolation: { escapeValue: false },
});

// The single app store owns preference and system-locale reactivity.
let readLocale: () => AppLocale = () => "pt-BR";
export function bindLocale(reader: () => AppLocale): void { readLocale = reader; }
export function localized<T>(zh: T, en: T, pt: T): T {
  const locale = readLocale();
  return locale === "pt-BR" ? pt : locale === "en-US" ? en : zh;
}
export function t(key: MessageKey, parameters?: Record<string, unknown>): string {
  return String(engine.t(key, { ...parameters, lng: readLocale() }));
}
export function formatDate(value: string | number | Date, options: Intl.DateTimeFormatOptions = {}): string {
  return new Intl.DateTimeFormat(readLocale(), options).format(new Date(value));
}
export function formatNumber(value: number): string {
  return new Intl.NumberFormat(readLocale()).format(value);
}

/** Runtime messages carry a stable identifier; user/model text remains untouched. */
export function translateMessage(value: string): string {
  if (!value.startsWith("@looi:")) return Object.hasOwn(extraZh, value) ? t(value as MessageKey) : value;
  const separator = value.indexOf("|");
  return separator < 0 ? t(value.slice(6) as MessageKey) : t(value.slice(6, separator) as MessageKey, JSON.parse(value.slice(separator + 1)));
}
