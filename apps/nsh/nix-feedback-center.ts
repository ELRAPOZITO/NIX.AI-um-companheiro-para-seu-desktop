/**
 * NIX Feedback Center 1.0 — Community & Support
 *
 * Arquitetura centralizada, local-first e orientada à privacidade para:
 * - Relatórios de bugs estruturados (15 categorias)
 * - Sugestões de funcionalidades (9 áreas)
 * - Feedback geral (avaliação opcional 1–5 estrelas e por dimensão)
 * - Programa de Compatibilidade Comunitária (NPU & Universal)
 * - Coleta técnica SOMENTE LEITURA com remoção individual de campos
 * - Sanitização rigorosa de privacidade (remove e-mails, tokens, IPs, caminhos, IMEI, logs brutos)
 * - Construção segura de URLs do GitHub Issues (com fallback automático para copiar + abrir)
 * - Rascunhos 100% offline (nunca envia automaticamente ao reconectar)
 * - Consulta opcional de Problemas Conhecidos com cache e sem credenciais administrativas
 *
 * Regras invioláveis:
 * - Zero tokens do GitHub embutidos no APK.
 * - Zero envio automático ou silencioso (sempre exige revisão e confirmação explícita do usuário).
 * - Login Google do NIX jamais é tratado como autenticação do GitHub.
 */

import type { HardwareCompatibilityReport, NixEdition } from "./nix-hardware-compatibility";

export const NIX_FEEDBACK_REPO_SLUG = "ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop";
export const NIX_FEEDBACK_REPO_URL = `https://github.com/${NIX_FEEDBACK_REPO_SLUG}`;
export const NIX_FEEDBACK_ISSUES_URL = `${NIX_FEEDBACK_REPO_URL}/issues`;
export const NIX_FEEDBACK_NEW_ISSUE_CHOOSER_URL = `${NIX_FEEDBACK_ISSUES_URL}/new/choose`;
export const NIX_FEEDBACK_NEW_ISSUE_URL = `${NIX_FEEDBACK_ISSUES_URL}/new`;

export const NIX_FEEDBACK_FILTER_URLS = {
  all: `${NIX_FEEDBACK_ISSUES_URL}`,
  openBugs: `${NIX_FEEDBACK_ISSUES_URL}?q=is%3Aissue+is%3Aopen+label%3Abug`,
  suggestions: `${NIX_FEEDBACK_ISSUES_URL}?q=is%3Aissue+label%3Aenhancement`,
  compatibility: `${NIX_FEEDBACK_ISSUES_URL}?q=is%3Aissue+label%3Acompatibility`,
  fixed: `${NIX_FEEDBACK_ISSUES_URL}?q=is%3Aissue+label%3Afixed`,
  knownIssues: `${NIX_FEEDBACK_ISSUES_URL}?q=is%3Aissue+is%3Aopen+label%3Aconfirmed`,
} as const;

export const NIX_FEEDBACK_TEMPLATE_FILES = {
  bug: "bug-report.yml",
  feature: "feature-request.yml",
  general: "general-feedback.yml",
  compatibility: "device-compatibility.yml",
} as const;

export type FeedbackReportKind = "bug" | "feature" | "general" | "compatibility";

export const BUG_CATEGORIES = [
  "Inicialização",
  "Inteligência artificial",
  "Memória",
  "Personalidade",
  "Expressões faciais",
  "Reconhecimento de voz",
  "Síntese de voz",
  "Visão",
  "Pesquisa na internet",
  "Login Google",
  "Download de modelos",
  "Compatibilidade NPU",
  "Desempenho",
  "Interface",
  "Outros",
] as const;

export type BugCategory = (typeof BUG_CATEGORIES)[number];

export const FEATURE_CATEGORIES = [
  "Personalidade",
  "Novas expressões",
  "Vozes",
  "Modelos locais",
  "Aparência",
  "Ferramentas",
  "Acessibilidade",
  "Compatibilidade",
  "Novas funcionalidades",
] as const;

export type FeatureCategory = (typeof FEATURE_CATEGORIES)[number];

export type BugFrequency = "sempre" | "frequente" | "ocasional" | "uma_vez";
export type BugSeverity = "baixa" | "media" | "alta" | "critica";

export type CompatibilityOutcome =
  | "worked_normal"
  | "worked_partial"
  | "had_issues"
  | "failed_to_start"
  | "model_load_failed"
  | "npu_incompatible"
  | "not_tested_yet";

export const COMPATIBILITY_OUTCOME_LABELS: Readonly<Record<CompatibilityOutcome, string>> = {
  worked_normal: "Funcionou normalmente",
  worked_partial: "Funcionou parcialmente",
  had_issues: "Apresentou problemas",
  failed_to_start: "Não conseguiu iniciar",
  model_load_failed: "Modelo não conseguiu carregar",
  npu_incompatible: "NPU incompatível",
  not_tested_yet: "Ainda não testado",
};

export const FEEDBACK_RATING_ASPECTS = [
  { id: "answerQuality", label: "Qualidade das respostas" },
  { id: "naturalness", label: "Naturalidade das conversas" },
  { id: "personality", label: "Personalidade" },
  { id: "expressions", label: "Expressões faciais" },
  { id: "speed", label: "Velocidade" },
  { id: "voiceQuality", label: "Qualidade da voz" },
  { id: "interface", label: "Interface" },
  { id: "setupEase", label: "Facilidade de configuração" },
] as const;

export type FeedbackRatingAspectId = (typeof FEEDBACK_RATING_ASPECTS)[number]["id"];

export interface TechnicalFieldInclusion {
  readonly appVersion: boolean;
  readonly edition: boolean;
  readonly deviceModel: boolean;
  readonly chipset: boolean;
  readonly androidAndAbi: boolean;
  readonly ramAndStorage: boolean;
  readonly activeModelAndBackend: boolean;
  readonly errorCode: boolean;
  readonly neuralComponents: boolean;
}

export const DEFAULT_TECHNICAL_INCLUSION: TechnicalFieldInclusion = {
  appVersion: true,
  edition: true,
  deviceModel: true,
  chipset: true,
  androidAndAbi: true,
  ramAndStorage: true,
  activeModelAndBackend: true,
  errorCode: true,
  neuralComponents: true,
};

export interface ReadonlyTechnicalSnapshot {
  readonly appVersion: string;
  readonly versionCode: number;
  readonly edition: NixEdition;
  readonly editionName: string;
  readonly manufacturer: string | null;
  readonly deviceModel: string | null;
  readonly chipset: string | null;
  readonly androidVersion: string | null;
  readonly abi: string | null;
  readonly physicalRamGb: string | null;
  readonly freeStorageGb: string | null;
  readonly activeModel: string | null;
  readonly quantization: string | null;
  readonly activeBackend: string | null;
  readonly errorCode: string | null;
  readonly neuralSummary: string | null;
}

export interface FeedbackScreenshotRef {
  readonly label: string;
  readonly previewDataUrl?: string;
}

export interface BugReportFormData {
  readonly title: string;
  readonly description: string;
  readonly category: BugCategory;
  readonly stepsToReproduce: string;
  readonly expectedBehavior: string;
  readonly observedBehavior: string;
  readonly frequency: BugFrequency;
  readonly severity: BugSeverity;
  readonly optionalLogSnippet: string;
  readonly includeTechnicalInfo: boolean;
  readonly technicalFields: TechnicalFieldInclusion;
  readonly screenshotNote: string;
}

export interface FeatureRequestFormData {
  readonly title: string;
  readonly category: FeatureCategory;
  readonly description: string;
  readonly problemSolved: string;
  readonly desiredBehavior: string;
  readonly expectedBenefits: string;
  readonly screenshotNote: string;
}

export interface GeneralFeedbackFormData {
  readonly overallStars: number; // 0 = não avaliado, 1..5
  readonly aspectStars: Partial<Record<FeedbackRatingAspectId, number>>;
  readonly likedMost: string;
  readonly canImprove: string;
  readonly includeTechnicalInfo: boolean;
  readonly technicalFields: TechnicalFieldInclusion;
}

export interface CompatibilityReportFormData {
  readonly manufacturer: string;
  readonly exactModel: string;
  readonly chipset: string;
  readonly androidVersion: string;
  readonly physicalRam: string;
  readonly edition: NixEdition;
  readonly aiModelUsed: string;
  readonly activeBackend: string;
  readonly outcome: CompatibilityOutcome;
  readonly installResult: string;
  readonly inferenceResult: string;
  readonly voiceResult: string;
  readonly hearingResult: string;
  readonly visionResult: string;
  readonly observedPerformance: string;
  readonly problemsFound: string;
}

export interface FeedbackDraft {
  readonly id: string;
  readonly kind: FeedbackReportKind;
  readonly title: string;
  readonly updatedAtMs: number;
  readonly payload:
    | BugReportFormData
    | FeatureRequestFormData
    | GeneralFeedbackFormData
    | CompatibilityReportFormData;
}

export type KnownIssueStatus =
  | "reported"
  | "confirmed"
  | "investigating"
  | "in_progress"
  | "fixed";

export const KNOWN_ISSUE_STATUS_LABELS: Readonly<Record<KnownIssueStatus, string>> = {
  reported: "Problema relatado",
  confirmed: "Problema confirmado",
  investigating: "Em investigação",
  in_progress: "Correção em desenvolvimento",
  fixed: "Corrigido",
};

export interface KnownIssueItem {
  readonly id: string;
  readonly title: string;
  readonly status: KnownIssueStatus;
  readonly affectedVersion: string;
  readonly edition: "NIX.AI NPU" | "NIX.AI Universal" | "Ambas";
  readonly summary: string;
  readonly url: string;
  readonly source: "official_doc" | "github_public_issue";
}

/**
 * Lista oficial de problemas conhecidos e limitações documentadas (sem inventar status).
 * Complementada opcionalmente pelas issues públicas do GitHub quando online.
 */
export const OFFICIAL_KNOWN_ISSUES: readonly KnownIssueItem[] = [
  {
    id: "ki-npu-htp-v73",
    title: "Compatibilidade NPU restrita ao Qualcomm Hexagon HTP v73",
    status: "confirmed",
    affectedVersion: "1.19.0 – 1.19.2",
    edition: "NIX.AI NPU",
    summary:
      "Atualmente o binário NPU empacota apenas o skel HTP v73 (validado no Galaxy S23 Ultra / Snapdragon 8 Gen 2). Outros Snapdragons (HTP v75/v79) fazem fallback seguro para CPU ou devem usar NIX.AI Universal.",
    url: `${NIX_FEEDBACK_REPO_URL}/blob/experimental/s23-ultra-ai-engine/COMPATIBILITY.md`,
    source: "official_doc",
  },
  {
    id: "ki-google-auth-sdk",
    title: "Login Google nativo (Credential Manager) exige Android 14+ e Play Services",
    status: "confirmed",
    affectedVersion: "1.18.23+",
    edition: "Ambas",
    summary:
      "Em dispositivos Android < 14 ou sem Google Play Services atualizado, o login Google permanece opcional e indisponível, enquanto todos os recursos locais offline continuam funcionando normalmente.",
    url: `${NIX_FEEDBACK_REPO_URL}/blob/experimental/s23-ultra-ai-engine/INSTALLATION.md`,
    source: "official_doc",
  },
  {
    id: "ki-universal-community-validation",
    title: "Ampliação da matriz de dispositivos testados na edição Universal",
    status: "investigating",
    affectedVersion: "1.19.0+",
    edition: "NIX.AI Universal",
    summary:
      "A edição Universal foi validada em ELF (zero libs Hexagon/OpenCL) e no Galaxy S23 Ultra, aguardando relatos comunitários de Exynos, MediaTek Dimensity/Helio e Google Tensor.",
    url: NIX_FEEDBACK_FILTER_URLS.compatibility,
    source: "official_doc",
  },
  {
    id: "ki-unified-face-welcome",
    title: "Olhos circulares antigos na tela de boas-vindas e prévias das Configurações",
    status: "fixed",
    affectedVersion: "Corrigido na 1.19.0 (build 54)",
    edition: "Ambas",
    summary:
      "Substituído pelo sistema NIX Unified Face Identity com olhos retangulares arredondados (58×90) e boca original em pílula horizontal (26×5,2) em todas as telas.",
    url: `${NIX_FEEDBACK_REPO_URL}/releases/tag/v1.19.0`,
    source: "official_doc",
  },
];

// ---------------------------------------------------------------------------
// 1. Sanitização Rigorosa de Privacidade (Seção 10)
// ---------------------------------------------------------------------------

/**
 * Remove credenciais, tokens, e-mails, IPs, caminhos de usuário local, IMEI e
 * identificadores sensíveis antes de exibir a prévia ou compartilhar qualquer relato.
 */
export function sanitizeFeedbackText(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    // Tokens GitHub, Google API Keys, Bearer / JWT
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{16,}\b/g, "[TOKEN_REMOVIDO]")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[CHAVE_API_REMOVIDA]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}/gi, "Bearer [TOKEN_REMOVIDO]")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[JWT_REMOVIDO]")
    .replace(/(authorization|api[_-]?key|password|senha|token|secret)\s*[:=]\s*\S+/gi, "$1: [REMOVIDO]")
    // E-mails
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[EMAIL_REMOVIDO]")
    // Endereços IPv4 privados ou públicos
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g, "[IP_REMOVIDO]")
    // Caminhos locais com nomes de usuário (/home/user, C:\Users\user)
    .replace(/\/home\/[A-Za-z0-9._-]+/g, "/home/[USUARIO]")
    .replace(/[A-Za-z]:\\Users\\[A-Za-z0-9._-]+/gi, "C:\\Users\\[USUARIO]")
    // Possíveis IMEIs ou seriais longos explicitamente rotulados
    .replace(/\b(imei|serial|android_id|ro\.serialno)\s*[:=]\s*[A-Za-z0-9_-]{6,}/gi, "$1: [ID_REMOVIDO]")
    .replace(/\b\d{15}\b/g, "[IMEI_REMOVIDO]")
    .trim();
}

/** Sanitiza trechos opcionais de log técnico (limita tamanho para nunca despejar log inteiro). */
export function sanitizeTechnicalLog(rawLog: string, maxChars = 750): string {
  const cleaned = sanitizeFeedbackText(rawLog)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .slice(0, 18)
    .join("\n")
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars)}\n… [log truncado para privacidade e legibilidade]`;
}

export function inferModelQuantization(modelName: string | null | undefined): string | null {
  if (!modelName) return null;
  const m = /(Q[2-8]_[0K](?:_[SML])?|INT[48](?:_HTP)?|FP16|BF16)/i.exec(modelName);
  return m ? m[1].toUpperCase() : null;
}

/** Coleta somente leitura das informações técnicas já disponíveis em memória (zero benchmark). */
export function buildReadonlyTechnicalSnapshot(input: {
  readonly appVersion: string;
  readonly versionCode: number;
  readonly hwReport: HardwareCompatibilityReport;
  readonly activeModel: string | null;
  readonly lastError?: string | null;
  readonly hearingCount?: number;
  readonly voiceCount?: number;
  readonly visionReady?: boolean;
}): ReadonlyTechnicalSnapshot {
  const hw = input.hwReport;
  const neuralParts: string[] = [];
  if (typeof input.hearingCount === "number") neuralParts.push(`Audição: ${input.hearingCount} pacote(s)`);
  if (typeof input.voiceCount === "number") neuralParts.push(`Voz: ${input.voiceCount} pacote(s)`);
  if (typeof input.visionReady === "boolean") neuralParts.push(`Visão: ${input.visionReady ? "ativa" : "inativa"}`);

  return {
    appVersion: input.appVersion,
    versionCode: input.versionCode,
    edition: hw.edition,
    editionName: hw.editionName,
    manufacturer: hw.manufacturer,
    deviceModel: hw.model,
    chipset: hw.chipset,
    androidVersion: hw.androidVersion,
    abi: hw.abi ?? hw.cpuArch,
    physicalRamGb: hw.physicalRamMb !== null ? `${(hw.physicalRamMb / 1024).toFixed(1)} GB` : null,
    freeStorageGb: hw.storageAvailGb !== null ? `${hw.storageAvailGb.toFixed(1)} GB` : null,
    activeModel: input.activeModel,
    quantization: inferModelQuantization(input.activeModel),
    activeBackend: hw.activeExecutionBackend,
    errorCode: input.lastError ? sanitizeFeedbackText(input.lastError).slice(0, 140) : null,
    neuralSummary: neuralParts.length > 0 ? neuralParts.join(" · ") : null,
  };
}

export function formatTechnicalSnapshotMarkdown(
  snap: ReadonlyTechnicalSnapshot,
  fields: TechnicalFieldInclusion,
): string {
  const lines: string[] = [];
  if (fields.appVersion) lines.push(`- **Versão do app:** ${snap.appVersion} (build ${snap.versionCode})`);
  if (fields.edition) lines.push(`- **Edição:** ${snap.editionName}`);
  if (fields.deviceModel) {
    const dev = [snap.manufacturer, snap.deviceModel].filter(Boolean).join(" ") || "Não informado";
    lines.push(`- **Dispositivo:** ${dev}`);
  }
  if (fields.chipset) lines.push(`- **Chipset / SoC:** ${snap.chipset ?? "Não informado"}`);
  if (fields.androidAndAbi) {
    lines.push(`- **Sistema / ABI:** ${snap.androidVersion ?? "Android"} · ${snap.abi ?? "arm64-v8a"}`);
  }
  if (fields.ramAndStorage) {
    lines.push(
      `- **RAM física / Espaço livre:** ${snap.physicalRamGb ?? "n/d"} / ${snap.freeStorageGb ?? "n/d"}`,
    );
  }
  if (fields.activeModelAndBackend) {
    const q = snap.quantization ? ` (${snap.quantization})` : "";
    lines.push(
      `- **Modelo / Backend ativo:** ${snap.activeModel ?? "Nenhum carregado"}${q} · ${snap.activeBackend ?? "n/d"}`,
    );
  }
  if (fields.neuralComponents && snap.neuralSummary) {
    lines.push(`- **Componentes neurais:** ${snap.neuralSummary}`);
  }
  if (fields.errorCode && snap.errorCode) {
    lines.push(`- **Último erro relevante:** \`${snap.errorCode}\``);
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// 2. Validação & Formatação de Relatórios + URL Segura do GitHub Issues
// ---------------------------------------------------------------------------

export interface PreparedFeedbackSubmission {
  readonly kind: FeedbackReportKind;
  readonly templateFile: string;
  readonly title: string;
  readonly labels: readonly string[];
  readonly markdownBody: string;
  readonly githubUrl: string;
  readonly fallbackTemplateUrl: string;
  readonly urlTruncated: boolean;
  readonly warnings: readonly string[];
}

export interface FeedbackValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

const BUG_CATEGORY_LABELS: Partial<Record<BugCategory, string>> = {
  Personalidade: "personality",
  "Expressões faciais": "facial-expressions",
  "Reconhecimento de voz": "voice",
  "Síntese de voz": "voice",
  Visão: "vision",
  Desempenho: "performance",
  "Download de modelos": "model-download",
  "Login Google": "google-auth",
  Interface: "ui-ux",
  "Compatibilidade NPU": "compatibility",
};

const FEATURE_CATEGORY_LABELS: Partial<Record<FeatureCategory, string>> = {
  Personalidade: "personality",
  "Novas expressões": "facial-expressions",
  Vozes: "voice",
  Aparência: "ui-ux",
  Compatibilidade: "compatibility",
  Acessibilidade: "accessibility",
};

const MAX_SAFE_GITHUB_URL_LEN = 6800;

export function validateBugReport(form: BugReportFormData): FeedbackValidationResult {
  const errors: string[] = [];
  if (form.title.trim().length < 4) errors.push("Informe um título curto descrevendo o problema (mínimo 4 caracteres).");
  if (form.description.trim().length < 10) errors.push("Descreva o que aconteceu (mínimo 10 caracteres).");
  return { valid: errors.length === 0, errors };
}

export function validateFeatureRequest(form: FeatureRequestFormData): FeedbackValidationResult {
  const errors: string[] = [];
  if (form.title.trim().length < 4) errors.push("Informe um nome para a sugestão (mínimo 4 caracteres).");
  if (form.description.trim().length < 10) errors.push("Descreva sua ideia (mínimo 10 caracteres).");
  return { valid: errors.length === 0, errors };
}

export function validateGeneralFeedback(form: GeneralFeedbackFormData): FeedbackValidationResult {
  const errors: string[] = [];
  const hasStars = form.overallStars > 0 || Object.values(form.aspectStars).some((v) => (v ?? 0) > 0);
  const hasText = form.likedMost.trim().length >= 3 || form.canImprove.trim().length >= 3;
  if (!hasStars && !hasText) {
    errors.push("Preencha ao menos uma avaliação ou um comentário antes de preparar o feedback.");
  }
  return { valid: errors.length === 0, errors };
}

export function validateCompatibilityReport(form: CompatibilityReportFormData): FeedbackValidationResult {
  const errors: string[] = [];
  if (!form.manufacturer.trim() && !form.exactModel.trim()) {
    errors.push("Informe pelo menos o fabricante ou o modelo exato do aparelho.");
  }
  return { valid: errors.length === 0, errors };
}

function finalizeGitHubSubmission(input: {
  readonly kind: FeedbackReportKind;
  readonly title: string;
  readonly labels: readonly string[];
  readonly markdownBody: string;
  readonly hasScreenshotNote?: boolean;
}): PreparedFeedbackSubmission {
  const templateFile = NIX_FEEDBACK_TEMPLATE_FILES[input.kind];
  const uniqueLabels = Array.from(new Set(input.labels.filter(Boolean)));
  const cleanTitle = sanitizeFeedbackText(input.title).slice(0, 120);
  const cleanBody = sanitizeFeedbackText(input.markdownBody);

  const fallbackTemplateUrl = `${NIX_FEEDBACK_NEW_ISSUE_URL}?template=${encodeURIComponent(templateFile)}&labels=${encodeURIComponent(uniqueLabels.join(","))}&title=${encodeURIComponent(cleanTitle)}`;
  const fullUrl = `${fallbackTemplateUrl}&body=${encodeURIComponent(cleanBody)}`;

  const warnings: string[] = [
    "Relatos publicados no GitHub Issues são públicos. Revise a prévia abaixo e remova qualquer dado pessoal antes de continuar.",
  ];
  if (input.hasScreenshotNote) {
    warnings.push(
      "O GitHub não permite anexar imagens automaticamente pela URL: após abrir a página, anexe sua captura manualmente no campo de descrição.",
    );
  }

  const urlTruncated = fullUrl.length > MAX_SAFE_GITHUB_URL_LEN;
  if (urlTruncated) {
    warnings.push(
      "Este relatório ficou extenso para preenchimento automático via URL. Use 'Copiar relatório' e cole diretamente no formulário aberto no GitHub.",
    );
  }

  return {
    kind: input.kind,
    templateFile,
    title: cleanTitle,
    labels: uniqueLabels,
    markdownBody: cleanBody,
    githubUrl: urlTruncated ? fallbackTemplateUrl : fullUrl,
    fallbackTemplateUrl,
    urlTruncated,
    warnings,
  };
}

export function prepareBugSubmission(
  form: BugReportFormData,
  techSnap?: ReadonlyTechnicalSnapshot | null,
): PreparedFeedbackSubmission {
  const labels = ["bug", "needs-triage"];
  if (techSnap?.edition === "npu") labels.push("nix-npu");
  else if (techSnap?.edition === "universal") labels.push("nix-universal");
  const catLabel = BUG_CATEGORY_LABELS[form.category];
  if (catLabel) labels.push(catLabel);

  const freqMap: Record<BugFrequency, string> = {
    sempre: "Sempre",
    frequente: "Frequentemente",
    ocasional: "Ocasionalmente",
    uma_vez: "Aconteceu uma vez",
  };
  const sevMap: Record<BugSeverity, string> = {
    baixa: "Baixa",
    media: "Média",
    alta: "Alta",
    critica: "Crítica (impede o uso)",
  };

  const sections: string[] = [
    `### Funcionalidade afetada\n${form.category}`,
    `### Descrição do problema\n${sanitizeFeedbackText(form.description)}`,
  ];
  if (form.stepsToReproduce.trim()) {
    sections.push(`### Passos para reproduzir\n${sanitizeFeedbackText(form.stepsToReproduce)}`);
  }
  if (form.expectedBehavior.trim()) {
    sections.push(`### Comportamento esperado\n${sanitizeFeedbackText(form.expectedBehavior)}`);
  }
  if (form.observedBehavior.trim()) {
    sections.push(`### Comportamento observado\n${sanitizeFeedbackText(form.observedBehavior)}`);
  }
  sections.push(
    `### Frequência e gravidade percebida\n- **Frequência:** ${freqMap[form.frequency]}\n- **Gravidade percebida:** ${sevMap[form.severity]}`,
  );
  if (form.optionalLogSnippet.trim()) {
    sections.push(
      `### Trecho técnico / erro (sanitizado)\n\`\`\`text\n${sanitizeTechnicalLog(form.optionalLogSnippet)}\n\`\`\``,
    );
  }
  if (form.includeTechnicalInfo && techSnap) {
    const techMd = formatTechnicalSnapshotMarkdown(techSnap, form.technicalFields);
    if (techMd) sections.push(`### Informações técnicas (autorizadas pelo usuário)\n${techMd}`);
  }
  if (form.screenshotNote.trim()) {
    sections.push(
      `### Captura de tela (anexar manualmente no GitHub)\n${sanitizeFeedbackText(form.screenshotNote)}`,
    );
  }
  sections.push(
    "> _Relato preparado pelo NIX Feedback Center 1.0 · Status inicial: aguardando triagem (não confirmado automaticamente)._",
  );

  return finalizeGitHubSubmission({
    kind: "bug",
    title: `[Bug] ${form.title.trim()}`,
    labels,
    markdownBody: sections.join("\n\n"),
    hasScreenshotNote: Boolean(form.screenshotNote.trim()),
  });
}

export function prepareFeatureSubmission(
  form: FeatureRequestFormData,
  edition?: NixEdition,
): PreparedFeedbackSubmission {
  const labels = ["enhancement", "needs-triage"];
  if (edition === "npu") labels.push("nix-npu");
  else if (edition === "universal") labels.push("nix-universal");
  const catLabel = FEATURE_CATEGORY_LABELS[form.category];
  if (catLabel) labels.push(catLabel);

  const sections: string[] = [
    `### Área da sugestão\n${form.category}`,
    `### Descrição da ideia\n${sanitizeFeedbackText(form.description)}`,
  ];
  if (form.problemSolved.trim()) {
    sections.push(`### Problema que resolveria\n${sanitizeFeedbackText(form.problemSolved)}`);
  }
  if (form.desiredBehavior.trim()) {
    sections.push(`### Como gostaria que funcionasse\n${sanitizeFeedbackText(form.desiredBehavior)}`);
  }
  if (form.expectedBenefits.trim()) {
    sections.push(`### Benefícios esperados\n${sanitizeFeedbackText(form.expectedBenefits)}`);
  }
  if (form.screenshotNote.trim()) {
    sections.push(`### Referência visual (anexar manualmente no GitHub)\n${sanitizeFeedbackText(form.screenshotNote)}`);
  }
  sections.push("> _Sugestão preparada pelo NIX Feedback Center 1.0._");

  return finalizeGitHubSubmission({
    kind: "feature",
    title: `[Sugestão] ${form.title.trim()}`,
    labels,
    markdownBody: sections.join("\n\n"),
    hasScreenshotNote: Boolean(form.screenshotNote.trim()),
  });
}

export function prepareGeneralFeedbackSubmission(
  form: GeneralFeedbackFormData,
  techSnap?: ReadonlyTechnicalSnapshot | null,
): PreparedFeedbackSubmission {
  const labels = ["feedback"];
  if (techSnap?.edition === "npu") labels.push("nix-npu");
  else if (techSnap?.edition === "universal") labels.push("nix-universal");

  const starsStr = (n: number) => `${"★".repeat(n)}${"☆".repeat(5 - n)} (${n}/5)`;
  const sections: string[] = [];
  if (form.overallStars > 0) {
    sections.push(`### Avaliação geral\n${starsStr(form.overallStars)}`);
  }
  const aspectLines: string[] = [];
  for (const asp of FEEDBACK_RATING_ASPECTS) {
    const val = form.aspectStars[asp.id];
    if (val && val > 0) aspectLines.push(`- **${asp.label}:** ${starsStr(val)}`);
  }
  if (aspectLines.length > 0) {
    sections.push(`### Avaliação por aspecto\n${aspectLines.join("\n")}`);
  }
  if (form.likedMost.trim()) {
    sections.push(`### O que você mais gostou?\n${sanitizeFeedbackText(form.likedMost)}`);
  }
  if (form.canImprove.trim()) {
    sections.push(`### O que podemos melhorar?\n${sanitizeFeedbackText(form.canImprove)}`);
  }
  if (form.includeTechnicalInfo && techSnap) {
    const techMd = formatTechnicalSnapshotMarkdown(techSnap, form.technicalFields);
    if (techMd) sections.push(`### Contexto técnico opcional\n${techMd}`);
  }
  sections.push("> _Feedback preparado pelo NIX Feedback Center 1.0._");

  const titleSuffix = form.overallStars > 0 ? ` (${form.overallStars}/5)` : "";
  return finalizeGitHubSubmission({
    kind: "general",
    title: `[Feedback] Experiência com o NIX.AI${titleSuffix}`,
    labels,
    markdownBody: sections.join("\n\n"),
  });
}

export function prepareCompatibilitySubmission(
  form: CompatibilityReportFormData,
  appVersionLabel?: string,
): PreparedFeedbackSubmission {
  const labels = ["compatibility", "needs-triage", form.edition === "npu" ? "nix-npu" : "nix-universal"];
  const deviceLabel = [form.manufacturer.trim(), form.exactModel.trim()].filter(Boolean).join(" ") || "Dispositivo Android";
  const editionLabel = form.edition === "npu" ? "NIX.AI NPU" : "NIX.AI Universal";

  const rows = [
    `- **Tipo de registro:** Relato comunitário (aguardando validação oficial no COMPATIBILITY.md)`,
    `- **Fabricante:** ${sanitizeFeedbackText(form.manufacturer) || "Não informado"}`,
    `- **Modelo exato:** ${sanitizeFeedbackText(form.exactModel) || "Não informado"}`,
    `- **Processador / Chipset:** ${sanitizeFeedbackText(form.chipset) || "Não informado"}`,
    `- **Versão do Android:** ${sanitizeFeedbackText(form.androidVersion) || "Não informado"}`,
    `- **Memória RAM física:** ${sanitizeFeedbackText(form.physicalRam) || "Não informado"}`,
    `- **Edição instalada:** ${editionLabel}${appVersionLabel ? ` · ${appVersionLabel}` : ""}`,
    `- **Modelo de IA utilizado:** ${sanitizeFeedbackText(form.aiModelUsed) || "Não informado"}`,
    `- **Backend ativo:** ${sanitizeFeedbackText(form.activeBackend) || "Não informado"}`,
    `- **Resultado geral:** ${COMPATIBILITY_OUTCOME_LABELS[form.outcome]}`,
  ];

  const sections: string[] = [
    `### Dados do dispositivo e edição\n${rows.join("\n")}`,
    [
      "### Resultados por módulo",
      `- **Instalação:** ${sanitizeFeedbackText(form.installResult) || "Não informado"}`,
      `- **Inferência IA:** ${sanitizeFeedbackText(form.inferenceResult) || "Não informado"}`,
      `- **Síntese de voz (TTS):** ${sanitizeFeedbackText(form.voiceResult) || "Não informado"}`,
      `- **Audição / Microfone (STT):** ${sanitizeFeedbackText(form.hearingResult) || "Não informado"}`,
      `- **Visão local:** ${sanitizeFeedbackText(form.visionResult) || "Não informado"}`,
    ].join("\n"),
  ];
  if (form.observedPerformance.trim()) {
    sections.push(`### Desempenho observado\n${sanitizeFeedbackText(form.observedPerformance)}`);
  }
  if (form.problemsFound.trim()) {
    sections.push(`### Problemas encontrados\n${sanitizeFeedbackText(form.problemsFound)}`);
  }
  sections.push(
    "> _Relato comunitário preparado pelo NIX Feedback Center 1.0 · Não certifica o aparelho automaticamente até validação dos mantenedores._",
  );

  return finalizeGitHubSubmission({
    kind: "compatibility",
    title: `[Compatibilidade] ${deviceLabel} — ${editionLabel}`,
    labels,
    markdownBody: sections.join("\n\n"),
  });
}

// ---------------------------------------------------------------------------
// 3. Mensagens Amigáveis da Interface (Personalidade do NIX sem Humor Forçado)
// ---------------------------------------------------------------------------

export function getFeedbackNixToneMessage(
  event:
    | "welcome"
    | "bug_ready"
    | "feature_ready"
    | "general_ready"
    | "compat_ready"
    | "draft_saved"
    | "copied"
    | "opened_browser"
    | "cancelled",
): string {
  switch (event) {
    case "welcome":
      return "Me ajude a melhorar! Encontrou algum problema ou teve uma ideia legal? Quero saber!";
    case "bug_ready":
      return "Boa! Organizamos os detalhes com clareza para que os desenvolvedores consigam investigar. Revise a prévia antes de abrir no GitHub.";
    case "feature_ready":
      return "Ideia anotada e bem estruturada! Confira a prévia antes de publicar no GitHub.";
    case "general_ready":
      return "Obrigado por compartilhar sua experiência real. Revise a prévia abaixo antes de publicar.";
    case "compat_ready":
      return "Excelente! Seu relato comunitário ajuda outros usuários a saberem como o NIX se comporta nesse aparelho. Revise antes de abrir no GitHub.";
    case "draft_saved":
      return "Seu relato ficou guardadinho por aqui como rascunho local (ainda não enviado).";
    case "copied":
      return "Relatório copiado! Você pode colar no GitHub Issues ou compartilhar onde preferir.";
    case "opened_browser":
      return "Abrimos o GitHub no navegador. Lembre-se de confirmar a publicação por lá — o relato só é enviado quando você clica em publicar no GitHub.";
    case "cancelled":
      return "Compartilhamento cancelado. Nada foi enviado — seus dados continuam apenas no aparelho.";
  }
}

// ---------------------------------------------------------------------------
// 4. Armazenamento Local de Rascunhos Offline (Seção 14)
// ---------------------------------------------------------------------------

export class NixFeedbackDraftStore {
  private drafts: FeedbackDraft[] = [];
  private listeners = new Set<(drafts: readonly FeedbackDraft[]) => void>();

  list(): readonly FeedbackDraft[] {
    return [...this.drafts];
  }

  subscribe(fn: (drafts: readonly FeedbackDraft[]) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    const snap = this.list();
    for (const fn of this.listeners) fn(snap);
  }

  saveDraft(input: {
    readonly id?: string;
    readonly kind: FeedbackReportKind;
    readonly title: string;
    readonly payload: FeedbackDraft["payload"];
    readonly nowMs?: number;
  }): FeedbackDraft {
    const now = input.nowMs ?? Date.now();
    const id = input.id?.trim() || `draft-${input.kind}-${now}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanTitle = input.title.trim().slice(0, 100) || `Rascunho (${input.kind})`;
    const next: FeedbackDraft = {
      id,
      kind: input.kind,
      title: cleanTitle,
      updatedAtMs: now,
      payload: input.payload,
    };
    this.drafts = [next, ...this.drafts.filter((d) => d.id !== id)].slice(0, 20);
    this.emit();
    return next;
  }

  deleteDraft(id: string): boolean {
    const before = this.drafts.length;
    this.drafts = this.drafts.filter((d) => d.id !== id);
    if (this.drafts.length !== before) {
      this.emit();
      return true;
    }
    return false;
  }

  clearAll(): void {
    this.drafts = [];
    this.emit();
  }

  serialize(): string {
    return JSON.stringify(this.drafts);
  }

  loadFromJson(json: string): void {
    try {
      const parsed = JSON.parse(json);
      if (Array.isArray(parsed)) {
        this.drafts = parsed
          .filter((d): d is FeedbackDraft => Boolean(d && typeof d.id === "string" && typeof d.kind === "string"))
          .slice(0, 20);
        this.emit();
      }
    } catch {
      // Mantém lista vazia
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Consulta Opcional Cacheada da API Pública do GitHub (Sem Credenciais)
// ---------------------------------------------------------------------------

export interface PublicIssuesCache {
  readonly fetchedAtMs: number;
  readonly items: readonly KnownIssueItem[];
}

const PUBLIC_ISSUES_CACHE_TTL_MS = 5 * 60 * 1000;

function mapGitHubLabelsToStatus(labels: readonly string[], state: string): KnownIssueStatus {
  const lower = labels.map((l) => l.toLowerCase());
  if (lower.includes("fixed") || state === "closed") return "fixed";
  if (lower.includes("in-progress")) return "in_progress";
  if (lower.includes("confirmed")) return "confirmed";
  if (lower.includes("needs-reproduction")) return "investigating";
  return "reported";
}

function mapGitHubLabelsToEdition(labels: readonly string[]): KnownIssueItem["edition"] {
  const lower = labels.map((l) => l.toLowerCase());
  const hasNpu = lower.includes("nix-npu");
  const hasUni = lower.includes("nix-universal");
  if (hasNpu && !hasUni) return "NIX.AI NPU";
  if (hasUni && !hasNpu) return "NIX.AI Universal";
  return "Ambas";
}

/**
 * Consulta somente leitura da API pública do GitHub Issues (sem tokens administrativos),
 * respeitando cache de 5 minutos e fallback imediato para a lista oficial offline.
 */
export async function fetchPublicKnownIssuesCached(
  currentCache: PublicIssuesCache | null,
  fetchImpl: typeof fetch = fetch,
  nowMs = Date.now(),
): Promise<{ readonly cache: PublicIssuesCache; readonly fromCache: boolean; readonly error: string | null }> {
  if (currentCache && nowMs - currentCache.fetchedAtMs < PUBLIC_ISSUES_CACHE_TTL_MS) {
    return { cache: currentCache, fromCache: true, error: null };
  }
  try {
    const res = await fetchImpl(
      `https://api.github.com/repos/${NIX_FEEDBACK_REPO_SLUG}/issues?state=all&per_page=12&sort=updated`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "NIX.AI-FeedbackCenter/1.0",
        },
      },
    );
    if (!res.ok) {
      return {
        cache: currentCache ?? { fetchedAtMs: nowMs, items: [] },
        fromCache: false,
        error: `GitHub API retornou HTTP ${res.status} (exibindo lista oficial local).`,
      };
    }
    const raw = (await res.json()) as Array<{
      number?: number;
      title?: string;
      state?: string;
      html_url?: string;
      pull_request?: unknown;
      labels?: Array<{ name?: string }>;
    }>;
    const mapped: KnownIssueItem[] = [];
    for (const item of Array.isArray(raw) ? raw : []) {
      if (item.pull_request || !item.title || !item.html_url) continue;
      const lbls = (item.labels ?? []).map((l) => l.name ?? "").filter(Boolean);
      mapped.push({
        id: `gh-${item.number ?? mapped.length}`,
        title: `#${item.number ?? ""} ${item.title}`.trim(),
        status: mapGitHubLabelsToStatus(lbls, item.state ?? "open"),
        affectedVersion: "Relato público",
        edition: mapGitHubLabelsToEdition(lbls),
        summary: lbls.length > 0 ? `Labels: ${lbls.join(", ")}` : "Issue pública no repositório oficial.",
        url: item.html_url,
        source: "github_public_issue",
      });
    }
    return {
      cache: { fetchedAtMs: nowMs, items: mapped },
      fromCache: false,
      error: null,
    };
  } catch {
    return {
      cache: currentCache ?? { fetchedAtMs: 0, items: [] },
      fromCache: false,
      error: "Sem conexão com a internet no momento (exibindo lista oficial local).",
    };
  }
}

/** Interface preparada para eventual canal privado futuro de feedback (Seção 13). */
export interface FeedbackTransportAdapter {
  readonly id: string;
  readonly requiresAccount: boolean;
  prepareSubmission(submission: PreparedFeedbackSubmission): Promise<{ readonly ok: boolean; readonly message: string }>;
}
