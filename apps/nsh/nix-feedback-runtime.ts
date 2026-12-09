/**
 * Runtime reativo local-first do NIX Feedback Center 1.0:
 * - Persiste rascunhos offline em Storage (`nix-feedback-drafts-v1`), nunca enviando automaticamente.
 * - Mantém prévia local temporária de captura selecionada pelo seletor nativo Android (SAF).
 * - Cacheia consulta pública opcional de issues do GitHub sem credenciais.
 */

import { signal, Storage } from "nsh";
import {
  fetchPublicKnownIssuesCached,
  NixFeedbackDraftStore,
  type FeedbackDraft,
  type FeedbackScreenshotRef,
  type PublicIssuesCache,
} from "./nix-feedback-center";

const DRAFTS_STORAGE_KEY = "nix-feedback-drafts-v1";

export const nixFeedbackDraftStore = new NixFeedbackDraftStore();
export const nixFeedbackDrafts = signal<readonly FeedbackDraft[]>([]);
export const nixFeedbackScreenshot = signal<FeedbackScreenshotRef | null>(null);
export const nixPublicIssuesCache = signal<PublicIssuesCache | null>(null);
export const nixPublicIssuesError = signal<string | null>(null);
export const nixPublicIssuesLoading = signal<boolean>(false);

let hydrated = false;
let shareTextSender: ((title: string, text: string) => void) | null = null;
let screenshotPickerSender: (() => void) | null = null;

nixFeedbackDraftStore.subscribe((drafts) => {
  nixFeedbackDrafts.set(drafts);
  void Storage.setItem(DRAFTS_STORAGE_KEY, nixFeedbackDraftStore.serialize()).catch(() => {});
});

export async function hydrateNixFeedbackRuntime(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await Storage.getItem(DRAFTS_STORAGE_KEY);
    if (raw) nixFeedbackDraftStore.loadFromJson(raw);
  } catch {
    // Mantém rascunhos vazios
  }
}

export function registerNativeFeedbackHelpers(helpers: {
  readonly shareText: (title: string, text: string) => void;
  readonly pickScreenshot: () => void;
}): void {
  shareTextSender = helpers.shareText;
  screenshotPickerSender = helpers.pickScreenshot;
}

export function triggerNativeAndroidShare(title: string, text: string): boolean {
  if (!shareTextSender) return false;
  shareTextSender(title, text);
  return true;
}

export function triggerNativeFeedbackScreenshotPicker(): boolean {
  if (!screenshotPickerSender) return false;
  screenshotPickerSender();
  return true;
}

export function setFeedbackScreenshotPreview(ref: FeedbackScreenshotRef | null): void {
  nixFeedbackScreenshot.set(ref);
}

export async function refreshPublicKnownIssues(): Promise<void> {
  if (nixPublicIssuesLoading()) return;
  nixPublicIssuesLoading.set(true);
  nixPublicIssuesError.set(null);
  try {
    const res = await fetchPublicKnownIssuesCached(nixPublicIssuesCache());
    nixPublicIssuesCache.set(res.cache);
    nixPublicIssuesError.set(res.error);
  } finally {
    nixPublicIssuesLoading.set(false);
  }
}
