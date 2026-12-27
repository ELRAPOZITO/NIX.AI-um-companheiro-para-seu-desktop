/**
 * Configurações -> Feedback e suporte (NIX Feedback Center 1.0 — Community & Support)
 *
 * Interface completa, acessível e 100% local-first:
 * - Apresentação com o rosto oficial do NIX (`NixOrganicFace` + `createPresentationFaceEngine`, zero inferência IA)
 * - 7 áreas: Relatar um bug, Sugerir uma funcionalidade, Enviar feedback, Relatar compatibilidade,
 *   Problemas conhecidos, Acompanhar relatos (+ Rascunhos offline) e Acessar o projeto no GitHub.
 * - Coleta técnica SOMENTE LEITURA com remoção individual de campos e prévia obrigatória antes de compartilhar.
 * - Funciona offline salvando rascunhos locais (nunca envia automaticamente ao reconectar).
 */

import { Clipboard, Image, nativeComponent, openUrl, platform, signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import release from "../generated/nix-release";
import {
  BUG_CATEGORIES,
  buildReadonlyTechnicalSnapshot,
  COMPATIBILITY_OUTCOME_LABELS,
  DEFAULT_TECHNICAL_INCLUSION,
  FEATURE_CATEGORIES,
  FEEDBACK_RATING_ASPECTS,
  getFeedbackNixToneMessage,
  KNOWN_ISSUE_STATUS_LABELS,
  NIX_FEEDBACK_FILTER_URLS,
  NIX_FEEDBACK_NEW_ISSUE_CHOOSER_URL,
  NIX_FEEDBACK_REPO_URL,
  OFFICIAL_KNOWN_ISSUES,
  prepareBugSubmission,
  prepareCompatibilitySubmission,
  prepareFeatureSubmission,
  prepareGeneralFeedbackSubmission,
  validateBugReport,
  validateCompatibilityReport,
  validateFeatureRequest,
  validateGeneralFeedback,
  type BugCategory,
  type BugFrequency,
  type BugReportFormData,
  type BugSeverity,
  type CompatibilityOutcome,
  type CompatibilityReportFormData,
  type FeatureCategory,
  type FeatureRequestFormData,
  type FeedbackDraft,
  type FeedbackRatingAspectId,
  type GeneralFeedbackFormData,
  type PreparedFeedbackSubmission,
  type TechnicalFieldInclusion,
} from "../nix-feedback-center";
import {
  nixFeedbackDrafts,
  nixFeedbackDraftStore,
  nixFeedbackScreenshot,
  nixPublicIssuesCache,
  nixPublicIssuesError,
  nixPublicIssuesLoading,
  refreshPublicKnownIssues,
  setFeedbackScreenshotPreview,
  triggerNativeAndroidShare,
  triggerNativeFeedbackScreenshotPicker,
} from "../nix-feedback-runtime";
import {
  evaluateHardwareCompatibility,
  NIX_GITHUB_RELEASES_URL,
  resolveEditionFromPackageId,
  type HardwareProbeInput,
} from "../nix-hardware-compatibility";
import { localAiStatus, nixAudioStatus, sharedTelemetrySummary } from "../nix-local-ai-state";
import { createPresentationFaceEngine } from "../nix-unified-face-identity";
import type { createAppStore } from "../store";
import { ActionButton, SelectField, SwitchRow } from "./Controls";
import { NixOrganicFace } from "./NixOrganicFace";
import { segmentPositionForIndex } from "../nix-theme-tokens";
import { SettingsCard } from "./SettingsControls";

type FeedbackTabId =
  | "bug"
  | "feature"
  | "general"
  | "compatibility"
  | "known_issues"
  | "track"
  | "github";

const FeedbackHardwareProbe = nativeComponent<
  { intervalMs: number; refresh: number },
  { snapshot: HardwareProbeInput }
>("nix.HardwareTelemetry", { props: ["intervalMs", "refresh"], events: ["snapshot"] });

const TECH_FIELD_LABELS: ReadonlyArray<{ key: keyof TechnicalFieldInclusion; label: string }> = [
  { key: "appVersion", label: "Versão do app e build" },
  { key: "edition", label: "Edição (NPU ou Universal)" },
  { key: "deviceModel", label: "Fabricante e modelo do aparelho" },
  { key: "chipset", label: "Chipset / processador" },
  { key: "androidAndAbi", label: "Versão do Android e ABI" },
  { key: "ramAndStorage", label: "RAM física e espaço livre" },
  { key: "activeModelAndBackend", label: "Modelo de IA ativo e backend" },
  { key: "neuralComponents", label: "Estado dos componentes neurais" },
  { key: "errorCode", label: "Último código de erro relevante" },
];

export function NixFeedbackCenterView(props: { store: ReturnType<typeof createAppStore> }) {
  const activeTab = signal<FeedbackTabId>("bug");
  const probeSnapshot = signal<HardwareProbeInput | null>(null);
  const previewSubmission = signal<PreparedFeedbackSubmission | null>(null);
  const statusBanner = signal<string>("");
  const validationErrors = signal<readonly string[]>([]);
  const editingDraftId = signal<string | undefined>(undefined);

  // Motor facial leve de apresentação usando a fonte única de verdade (zero inferência IA)
  const presentationFaceEngine = createPresentationFaceEngine();

  const currentEdition = () => resolveEditionFromPackageId(release.id);

  const techSnapshot = () => {
    const raw = probeSnapshot();
    const shared = sharedTelemetrySummary();
    const ai = localAiStatus();
    const audio = nixAudioStatus();
    const edition = currentEdition();
    const hwReport = evaluateHardwareCompatibility({
      edition,
      packageName: raw?.packageName ?? release.id,
      deviceManufacturer: raw?.deviceManufacturer ?? null,
      deviceModel: raw?.deviceModel ?? null,
      deviceBoard: raw?.deviceBoard ?? null,
      deviceHardware: raw?.deviceHardware ?? null,
      socModel: raw?.socModel ?? null,
      socManufacturer: raw?.socManufacturer ?? null,
      primaryAbi: raw?.primaryAbi ?? (platform.os === "android" ? "arm64-v8a" : null),
      cpuArch: raw?.cpuArch ?? null,
      androidRelease: raw?.androidRelease ?? null,
      androidSdk: raw?.androidSdk ?? null,
      ramTotalMb: raw?.ramTotalMb ?? null,
      ramAvailMb: raw?.ramAvailMb ?? shared.ramAvailMb ?? null,
      storageTotalGb: raw?.storageTotalGb ?? null,
      storageAvailGb: raw?.storageAvailGb ?? null,
      gpuModel: raw?.gpuModel ?? null,
      backendOpenClAvailable: raw?.backendOpenClAvailable ?? null,
      backendVulkanAvailable: raw?.backendVulkanAvailable ?? null,
      backendCdspRpcLibPresent: raw?.backendCdspRpcLibPresent ?? null,
      backendHexagonRpcAvailable: raw?.backendHexagonRpcAvailable ?? null,
      backendHexagonBundled: raw?.backendHexagonBundled ?? edition === "npu",
      backendHexagonHtpV73Bundled: raw?.backendHexagonHtpV73Bundled ?? edition === "npu",
      backendOpenClBundled: raw?.backendOpenClBundled ?? edition === "npu",
      backendUniversalCpuBundled: raw?.backendUniversalCpuBundled ?? true,
      backendLlamaBundled: raw?.backendLlamaBundled ?? true,
      runtimeActiveBackend: ai.activeBackendLabel ?? ai.activeBackend ?? null,
      runtimeFallbackReason: ai.fallbackReason ?? null,
    });
    return buildReadonlyTechnicalSnapshot({
      appVersion: release.version,
      versionCode: release.versionCode,
      hwReport,
      activeModel: ai.activeModel,
      lastError: ai.lastError,
      hearingCount: audio.installedHearingModels.length,
      voiceCount: audio.installedVoiceModels.length,
      visionReady: ai.visionActive,
    });
  };

  // --- Estado dos 4 formulários ---
  const bugForm = signal<BugReportFormData>({
    title: "",
    description: "",
    category: "Inteligência artificial",
    stepsToReproduce: "",
    expectedBehavior: "",
    observedBehavior: "",
    frequency: "sempre",
    severity: "media",
    optionalLogSnippet: "",
    includeTechnicalInfo: true,
    technicalFields: { ...DEFAULT_TECHNICAL_INCLUSION },
    screenshotNote: "",
  });

  const featureForm = signal<FeatureRequestFormData>({
    title: "",
    category: "Novas funcionalidades",
    description: "",
    problemSolved: "",
    desiredBehavior: "",
    expectedBenefits: "",
    screenshotNote: "",
  });

  const generalForm = signal<GeneralFeedbackFormData>({
    overallStars: 0,
    aspectStars: {},
    likedMost: "",
    canImprove: "",
    includeTechnicalInfo: false,
    technicalFields: { ...DEFAULT_TECHNICAL_INCLUSION },
  });

  const compatForm = signal<CompatibilityReportFormData>({
    manufacturer: "",
    exactModel: "",
    chipset: "",
    androidVersion: "",
    physicalRam: "",
    edition: currentEdition(),
    aiModelUsed: localAiStatus().activeModel ?? "",
    activeBackend: localAiStatus().activeBackendLabel ?? localAiStatus().activeBackend ?? "",
    outcome: "worked_normal",
    installResult: "Instalou normalmente",
    inferenceResult: "",
    voiceResult: "",
    hearingResult: "",
    visionResult: "",
    observedPerformance: "",
    problemsFound: "",
  });

  const prefillCompatFromHardware = () => {
    const snap = techSnapshot();
    compatForm.update((cur) => ({
      ...cur,
      manufacturer: snap.manufacturer ?? cur.manufacturer,
      exactModel: snap.deviceModel ?? cur.exactModel,
      chipset: snap.chipset ?? cur.chipset,
      androidVersion: snap.androidVersion ?? cur.androidVersion,
      physicalRam: snap.physicalRamGb ?? cur.physicalRam,
      edition: snap.edition,
      aiModelUsed: snap.activeModel ?? cur.aiModelUsed,
      activeBackend: snap.activeBackend ?? cur.activeBackend,
    }));
    statusBanner.set("Campos preenchidos somente por leitura (sem benchmark). Revise antes de enviar.");
  };

  const clearPreviewAndErrors = () => {
    previewSubmission.set(null);
    validationErrors.set([]);
  };

  const handlePrepareBug = () => {
    const form = {
      ...bugForm(),
      screenshotNote: nixFeedbackScreenshot()?.label
        ? `Captura selecionada localmente: ${nixFeedbackScreenshot()!.label}`
        : bugForm().screenshotNote,
    };
    const v = validateBugReport(form);
    validationErrors.set(v.errors);
    if (!v.valid) return;
    previewSubmission.set(prepareBugSubmission(form, techSnapshot()));
    statusBanner.set(getFeedbackNixToneMessage("bug_ready"));
  };

  const handlePrepareFeature = () => {
    const form = {
      ...featureForm(),
      screenshotNote: nixFeedbackScreenshot()?.label
        ? `Referência selecionada localmente: ${nixFeedbackScreenshot()!.label}`
        : featureForm().screenshotNote,
    };
    const v = validateFeatureRequest(form);
    validationErrors.set(v.errors);
    if (!v.valid) return;
    previewSubmission.set(prepareFeatureSubmission(form, currentEdition()));
    statusBanner.set(getFeedbackNixToneMessage("feature_ready"));
  };

  const handlePrepareGeneral = () => {
    const form = generalForm();
    const v = validateGeneralFeedback(form);
    validationErrors.set(v.errors);
    if (!v.valid) return;
    previewSubmission.set(prepareGeneralFeedbackSubmission(form, techSnapshot()));
    statusBanner.set(getFeedbackNixToneMessage("general_ready"));
  };

  const handlePrepareCompat = () => {
    const form = compatForm();
    const v = validateCompatibilityReport(form);
    validationErrors.set(v.errors);
    if (!v.valid) return;
    previewSubmission.set(
      prepareCompatibilitySubmission(form, `${release.version} (build ${release.versionCode})`),
    );
    statusBanner.set(getFeedbackNixToneMessage("compat_ready"));
  };

  const handleSaveCurrentDraft = () => {
    const tab = activeTab();
    if (tab === "bug") {
      const f = bugForm();
      const saved = nixFeedbackDraftStore.saveDraft({
        id: editingDraftId(),
        kind: "bug",
        title: f.title || `Bug: ${f.category}`,
        payload: f,
      });
      editingDraftId.set(saved.id);
    } else if (tab === "feature") {
      const f = featureForm();
      const saved = nixFeedbackDraftStore.saveDraft({
        id: editingDraftId(),
        kind: "feature",
        title: f.title || `Sugestão: ${f.category}`,
        payload: f,
      });
      editingDraftId.set(saved.id);
    } else if (tab === "general") {
      const f = generalForm();
      const saved = nixFeedbackDraftStore.saveDraft({
        id: editingDraftId(),
        kind: "general",
        title: f.overallStars > 0 ? `Feedback (${f.overallStars}/5)` : "Feedback geral",
        payload: f,
      });
      editingDraftId.set(saved.id);
    } else if (tab === "compatibility") {
      const f = compatForm();
      const saved = nixFeedbackDraftStore.saveDraft({
        id: editingDraftId(),
        kind: "compatibility",
        title: `Compatibilidade: ${[f.manufacturer, f.exactModel].filter(Boolean).join(" ") || "Android"}`,
        payload: f,
      });
      editingDraftId.set(saved.id);
    } else {
      return;
    }
    statusBanner.set(getFeedbackNixToneMessage("draft_saved"));
  };

  const handleResumeDraft = (draft: FeedbackDraft) => {
    editingDraftId.set(draft.id);
    clearPreviewAndErrors();
    if (draft.kind === "bug") {
      bugForm.set(draft.payload as BugReportFormData);
      activeTab.set("bug");
    } else if (draft.kind === "feature") {
      featureForm.set(draft.payload as FeatureRequestFormData);
      activeTab.set("feature");
    } else if (draft.kind === "general") {
      generalForm.set(draft.payload as GeneralFeedbackFormData);
      activeTab.set("general");
    } else if (draft.kind === "compatibility") {
      compatForm.set(draft.payload as CompatibilityReportFormData);
      activeTab.set("compatibility");
    }
    statusBanner.set("Rascunho retomado. Nada é enviado automaticamente sem sua confirmação.");
  };

  const handleCopySubmission = async (sub: PreparedFeedbackSubmission) => {
    const full = `# ${sub.title}\n\n${sub.markdownBody}`;
    try {
      await Clipboard.writeText(full);
      statusBanner.set(getFeedbackNixToneMessage("copied"));
    } catch {
      statusBanner.set("Não foi possível acessar a área de transferência.");
    }
  };

  const handleOpenGitHubSubmission = async (sub: PreparedFeedbackSubmission) => {
    if (sub.urlTruncated) {
      await Clipboard.writeText(`# ${sub.title}\n\n${sub.markdownBody}`).catch(() => {});
    }
    try {
      await openUrl(sub.githubUrl);
      statusBanner.set(getFeedbackNixToneMessage("opened_browser"));
    } catch {
      statusBanner.set("Não foi possível abrir o navegador. Use 'Copiar relatório' para salvar ou compartilhar.");
    }
  };

  const handleAndroidShare = (sub: PreparedFeedbackSubmission) => {
    const full = `${sub.title}\n\n${sub.markdownBody}`;
    const ok = triggerNativeAndroidShare(sub.title, full);
    if (!ok) {
      void handleCopySubmission(sub);
    } else {
      statusBanner.set("Menu de compartilhamento do Android aberto. Nenhum dado foi enviado automaticamente.");
    }
  };

  const renderStarPicker = (
    label: string,
    value: () => number,
    onChange: (n: number) => void,
    testPrefix: string,
  ) => (
    <View class="flex-row items-center justify-between gap-2 py-1 border-b border-border/50">
      <Text class="text-sm font-medium text-foreground flex-1">{label}</Text>
      <View class="flex-row gap-1">
        <Each of={[1, 2, 3, 4, 5] as const}>{(star) => (
          <ActionButton
            testID={`${testPrefix}-${star()}`}
            compact={true}
            kind={value() >= star() ? "primary" : "quiet"}
            label={value() >= star() ? "★" : "☆"}
            onPress={() => onChange(value() === star() ? 0 : star())}
          />
        )}</Each>
      </View>
    </View>
  );

  const renderTechnicalFieldToggles = (
    enabled: () => boolean,
    setEnabled: (v: boolean) => void,
    fields: () => TechnicalFieldInclusion,
    toggleField: (k: keyof TechnicalFieldInclusion, v: boolean) => void,
  ) => (
    <View class="rounded-[20px] bg-card p-4 gap-3">
      <SwitchRow
        testID="nix-fb-include-tech"
        variant="flat"
        label="Anexar informações técnicas (opcional, somente leitura)"
        description="Nunca inclui histórico de conversas, memórias, e-mail Google, tokens, IP ou IMEI."
        checked={enabled()}
        onChange={setEnabled}
      />
      <If when={enabled()}>
        <View class="gap-1 pt-1">
          <Text class="text-[11px] font-semibold text-muted-foreground">
            REMOVA INDIVIDUALMENTE QUALQUER DADO QUE NÃO DESEJE COMPARTILHAR:
          </Text>
          <Each of={TECH_FIELD_LABELS}>{(item) => (
            <SwitchRow
              variant="flat"
              label={item().label}
              checked={fields()[item().key]}
              onChange={(checked) => toggleField(item().key, checked)}
            />
          )}</Each>
        </View>
      </If>
    </View>
  );

  const renderScreenshotPickerBlock = () => (
    <View class="rounded-[20px] bg-card p-4 gap-3">
      <Text class="text-xs font-semibold text-foreground">Captura de tela opcional (manual)</Text>
      <Text class="text-sm text-muted-foreground">
        Usa o seletor nativo do Android sem pedir acesso amplo à galeria. Atenção: capturas podem conter notificações ou dados pessoais — revise antes de anexar no GitHub.
      </Text>
      <View class="flex-row flex-wrap gap-2">
        <ActionButton
          testID="nix-fb-pick-screenshot"
          compact={true}
          kind="quiet"
          label="Selecionar captura"
          onPress={() => {
            const ok = triggerNativeFeedbackScreenshotPicker();
            if (!ok) {
              statusBanner.set("Seletor nativo disponível no Android. Você também pode anexar a captura diretamente no GitHub.");
            }
          }}
        />
        <If when={Boolean(nixFeedbackScreenshot())}>
          <ActionButton
            compact={true}
            kind="quiet"
            label="Remover captura"
            onPress={() => setFeedbackScreenshotPreview(null)}
          />
        </If>
      </View>
      <If when={Boolean(nixFeedbackScreenshot())}>
        <View class="gap-1.5 pt-1">
          <Text class="text-xs text-foreground">
            {`Selecionada: ${nixFeedbackScreenshot()!.label} (nunca enviada silenciosamente — anexe na página do GitHub)`}
          </Text>
          <If when={Boolean(nixFeedbackScreenshot()?.previewDataUrl)}>
            <Image
              src={nixFeedbackScreenshot()!.previewDataUrl!}
              class="w-40 h-24 rounded-lg border border-border"
            />
          </If>
        </View>
      </If>
    </View>
  );

  const allKnownIssues = () => {
    const remote = nixPublicIssuesCache()?.items ?? [];
    return [...remote, ...OFFICIAL_KNOWN_ISSUES];
  };

  return (
    <View class="gap-3">
      <If when={platform.os === "android"}>
        <FeedbackHardwareProbe
          intervalMs={0}
          refresh={1}
          onSnapshot={(snap) => probeSnapshot.set(snap)}
        />
      </If>

      {/* Apresentação com o rosto oficial do NIX (geometria compartilhada, zero inferência IA) */}
      <SettingsCard
        icon="message"
        title="Central de feedback"
        description="Relate problemas, sugira melhorias ou informe como o app funciona no seu aparelho."
      >
        <View class="flex-row items-center gap-3">
          <View
            style={{
              width: 86,
              height: 68,
              borderRadius: 16,
              overflow: "hidden",
              backgroundColor: props.store.nixLook().colors.background,
            }}
          >
            <NixOrganicFace
              testID="nix-feedback-unified-face"
              active={true}
              engine={presentationFaceEngine}
              config={props.store.nixLook().face}
              eyeColor={props.store.nixEyeColor()}
              eyeTint={props.store.nixLook().colors.eyes}
              fitToContainer={true}
            />
          </View>
          <View class="flex-1 gap-1">
            <Text class="text-sm font-semibold text-foreground">
              {getFeedbackNixToneMessage("welcome")}
            </Text>
            <Text class="text-sm text-muted-foreground">
              Nenhum relato é enviado automaticamente. Você revisa tudo antes de abrir no GitHub Issues (ou copiar/compartilhar offline).
            </Text>
          </View>
        </View>
      </SettingsCard>

      {/* Navegação das 7 opções do Feedback Center */}
      <View class="gap-0.5">
        <Each of={[
          { id: "bug" as FeedbackTabId, icon: "edit" as const, label: "Relatar um bug" },
          { id: "feature" as FeedbackTabId, icon: "sparkle" as const, label: "Sugerir funcionalidade" },
          { id: "general" as FeedbackTabId, icon: "message" as const, label: "Enviar feedback" },
          { id: "compatibility" as FeedbackTabId, icon: "display" as const, label: "Relatar compatibilidade" },
          { id: "known_issues" as FeedbackTabId, icon: "search" as const, label: "Problemas conhecidos" },
          { id: "track" as FeedbackTabId, icon: "clock" as const, label: `Acompanhar relatos (${nixFeedbackDrafts().length})` },
          { id: "github" as FeedbackTabId, icon: "globe" as const, label: "GitHub oficial" },
        ]} key={(item) => item.id}>{(tab, index) => (
          <ActionButton
            menuIcon={tab().icon} position={segmentPositionForIndex(index(), 7)}
            radio={true} testID={`nix-fb-tab-${tab().id}`}
            compact={true}
            kind={activeTab() === tab().id ? "primary" : "quiet"}
            label={tab().label}
            onPress={() => {
              activeTab.set(tab().id);
              clearPreviewAndErrors();
            }}
          />
        )}</Each>
      </View>

      <If when={Boolean(statusBanner())}>
        <View class="rounded-xl border border-border bg-muted px-3 py-2">
          <Text class="text-xs text-foreground">{statusBanner()}</Text>
        </View>
      </If>

      <If when={validationErrors().length > 0}>
        <View role="alert" class="rounded-xl border border-destructive/60 bg-muted px-3 py-2 gap-1">
          <Each of={validationErrors()}>{(err) => (
            <Text class="text-xs text-destructive">{`• ${err()}`}</Text>
          )}</Each>
        </View>
      </If>

      {/* Prévia obrigatória e revisão de privacidade antes de compartilhar */}
      <If when={Boolean(previewSubmission())}>
        <SettingsCard
          icon="shield"
          title="Revisão de privacidade antes de compartilhar"
          description="Confira exatamente o texto abaixo. Nada foi enviado ainda — você decide se abre no GitHub, copia ou cancela."
        >
          <View class="gap-2.5">
            <Each of={previewSubmission()!.warnings}>{(w) => (
              <Text class="text-xs text-warning">{`⚠ ${w()}`}</Text>
            )}</Each>

            <View class="rounded-xl border border-border bg-muted p-3 gap-1">
              <Text class="text-xs font-bold text-foreground">{previewSubmission()!.title}</Text>
              <Text class="text-[11px] text-muted-foreground">
                {`Labels: ${previewSubmission()!.labels.join(", ")}`}
              </Text>
              <Text class="text-xs text-foreground pt-1">{previewSubmission()!.markdownBody}</Text>
            </View>

            <Text class="text-sm text-muted-foreground">
              Publicar diretamente no GitHub Issues exige uma conta GitHub (sua conta Google do NIX não autentica no GitHub). Sem conta GitHub, use "Copiar relatório" ou "Compartilhar no Android".
            </Text>

            <View class="flex-row flex-wrap gap-2">
              <ActionButton
                testID="nix-fb-confirm-open-github"
                compact={true}
                kind="primary"
                label={previewSubmission()!.urlTruncated ? "Copiar e abrir GitHub" : "Abrir no GitHub Issues"}
                onPress={() => void handleOpenGitHubSubmission(previewSubmission()!)}
              />
              <ActionButton
                testID="nix-fb-copy-report"
                compact={true}
                kind="quiet"
                label="Copiar relatório"
                onPress={() => void handleCopySubmission(previewSubmission()!)}
              />
              <ActionButton
                testID="nix-fb-share-android"
                compact={true}
                kind="quiet"
                label="Compartilhar no Android"
                onPress={() => handleAndroidShare(previewSubmission()!)}
              />
              <ActionButton
                testID="nix-fb-save-draft-from-preview"
                compact={true}
                kind="quiet"
                label="Salvar rascunho"
                onPress={handleSaveCurrentDraft}
              />
              <ActionButton
                testID="nix-fb-cancel-preview"
                compact={true}
                kind="quiet"
                label="Cancelar"
                onPress={() => {
                  clearPreviewAndErrors();
                  statusBanner.set(getFeedbackNixToneMessage("cancelled"));
                }}
              />
            </View>
          </View>
        </SettingsCard>
      </If>

      {/* 1. RELATAR UM BUG */}
      <If when={activeTab() === "bug"}>
        <SettingsCard
          icon="message"
          title="Relatar um bug"
          description="Conte o que deu errado com suas próprias palavras — não precisa preencher termos técnicos que você não conhece."
        >
          <View class="gap-2.5">
            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Título do problema *</Text>
              <Input
                testID="nix-fb-bug-title"
                value={bugForm().title}
                maxLength={110}
                placeholder="Ex.: Microfone não transcreveu quando o chat estava fechado"
                onChange={(ev) => bugForm.update((f) => ({ ...f, title: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Funcionalidade afetada</Text>
              <SelectField
                compact={true}
                testID="nix-fb-bug-category"
                accessibilityLabel="Funcionalidade afetada"
                value={bugForm().category}
                items={BUG_CATEGORIES.map((c) => ({ value: c, title: c }))}
                onChange={(v) => bugForm.update((f) => ({ ...f, category: v as BugCategory }))}
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Descrição *</Text>
              <Input
                testID="nix-fb-bug-desc"
                value={bugForm().description}
                maxLength={1200}
                placeholder="Explique o que aconteceu (não inclua senhas, e-mails privados ou conversas pessoais)"
                onChange={(ev) => bugForm.update((f) => ({ ...f, description: ev.value }))}
                class="min-h-14 rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Passos para reproduzir (opcional)</Text>
              <Input
                value={bugForm().stepsToReproduce}
                maxLength={800}
                placeholder="1. Abri o app... 2. Toquei em..."
                onChange={(ev) => bugForm.update((f) => ({ ...f, stepsToReproduce: ev.value }))}
                class="min-h-12 rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Comportamento esperado (opcional)</Text>
              <Input
                value={bugForm().expectedBehavior}
                maxLength={500}
                placeholder="O que deveria ter acontecido"
                onChange={(ev) => bugForm.update((f) => ({ ...f, expectedBehavior: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Comportamento observado (opcional)</Text>
              <Input
                value={bugForm().observedBehavior}
                maxLength={500}
                placeholder="O que aconteceu de fato"
                onChange={(ev) => bugForm.update((f) => ({ ...f, observedBehavior: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="flex-row flex-wrap gap-2">
              <View class="flex-1 min-w-36 gap-1">
                <Text class="text-xs font-semibold text-foreground">Frequência</Text>
                <SelectField
                  compact={true}
                  accessibilityLabel="Frequência do problema"
                  value={bugForm().frequency}
                  items={[
                    { value: "sempre", title: "Sempre" },
                    { value: "frequente", title: "Frequentemente" },
                    { value: "ocasional", title: "Ocasionalmente" },
                    { value: "uma_vez", title: "Apenas uma vez" },
                  ]}
                  onChange={(v) => bugForm.update((f) => ({ ...f, frequency: v as BugFrequency }))}
                />
              </View>
              <View class="flex-1 min-w-36 gap-1">
                <Text class="text-xs font-semibold text-foreground">Gravidade percebida</Text>
                <SelectField
                  compact={true}
                  accessibilityLabel="Gravidade percebida"
                  value={bugForm().severity}
                  items={[
                    { value: "baixa", title: "Baixa" },
                    { value: "media", title: "Média" },
                    { value: "alta", title: "Alta" },
                    { value: "critica", title: "Crítica" },
                  ]}
                  onChange={(v) => bugForm.update((f) => ({ ...f, severity: v as BugSeverity }))}
                />
              </View>
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Mensagem de erro / log opcional (sanitizado automaticamente)</Text>
              <Input
                value={bugForm().optionalLogSnippet}
                maxLength={800}
                placeholder="Cole apenas o código ou linha de erro relevante (tokens, e-mails e IPs são removidos)"
                onChange={(ev) => bugForm.update((f) => ({ ...f, optionalLogSnippet: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            {renderScreenshotPickerBlock()}

            {renderTechnicalFieldToggles(
              () => bugForm().includeTechnicalInfo,
              (v) => bugForm.update((f) => ({ ...f, includeTechnicalInfo: v })),
              () => bugForm().technicalFields,
              (k, v) =>
                bugForm.update((f) => ({
                  ...f,
                  technicalFields: { ...f.technicalFields, [k]: v },
                })),
            )}

            <View class="gap-2 pt-1">
              <ActionButton
                testID="nix-fb-bug-prepare"
                compact={true}
                kind="primary"
                label="Revisar e preparar relato"
                onPress={handlePrepareBug}
              />
              <ActionButton
                testID="nix-fb-bug-draft"
                compact={true}
                kind="quiet"
                label="Salvar rascunho offline"
                onPress={handleSaveCurrentDraft}
              />
            </View>
          </View>
        </SettingsCard>
      </If>

      {/* 2. SUGERIR UMA FUNCIONALIDADE */}
      <If when={activeTab() === "feature"}>
        <SettingsCard
          icon="sparkle"
          title="Sugerir uma funcionalidade"
          description="Tem uma ideia para personalidade, novas expressões, vozes, modelos locais, aparência ou ferramentas? Conte aqui."
        >
          <View class="gap-2.5">
            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Nome da sugestão *</Text>
              <Input
                testID="nix-fb-feature-title"
                value={featureForm().title}
                maxLength={110}
                placeholder="Ex.: Atalho de voz para modo estudo"
                onChange={(ev) => featureForm.update((f) => ({ ...f, title: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Área</Text>
              <SelectField
                compact={true}
                accessibilityLabel="Área da sugestão"
                value={featureForm().category}
                items={FEATURE_CATEGORIES.map((c) => ({ value: c, title: c }))}
                onChange={(v) => featureForm.update((f) => ({ ...f, category: v as FeatureCategory }))}
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Descrição da ideia *</Text>
              <Input
                testID="nix-fb-feature-desc"
                value={featureForm().description}
                maxLength={1200}
                placeholder="Explique sua ideia"
                onChange={(ev) => featureForm.update((f) => ({ ...f, description: ev.value }))}
                class="min-h-14 rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Problema que ela resolveria (opcional)</Text>
              <Input
                value={featureForm().problemSolved}
                maxLength={600}
                placeholder="Qual dificuldade atual isso ajudaria a resolver?"
                onChange={(ev) => featureForm.update((f) => ({ ...f, problemSolved: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Como você gostaria que funcionasse (opcional)</Text>
              <Input
                value={featureForm().desiredBehavior}
                maxLength={600}
                placeholder="Como imaginou usar no dia a dia?"
                onChange={(ev) => featureForm.update((f) => ({ ...f, desiredBehavior: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Benefícios esperados (opcional)</Text>
              <Input
                value={featureForm().expectedBenefits}
                maxLength={500}
                placeholder="O que ficaria melhor para você e outros usuários?"
                onChange={(ev) => featureForm.update((f) => ({ ...f, expectedBenefits: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            {renderScreenshotPickerBlock()}

            <View class="gap-2 pt-1">
              <ActionButton
                testID="nix-fb-feature-prepare"
                compact={true}
                kind="primary"
                label="Revisar e preparar sugestão"
                onPress={handlePrepareFeature}
              />
              <ActionButton
                compact={true}
                kind="quiet"
                label="Salvar rascunho offline"
                onPress={handleSaveCurrentDraft}
              />
            </View>
          </View>
        </SettingsCard>
      </If>

      {/* 3. ENVIAR FEEDBACK GERAL */}
      <If when={activeTab() === "general"}>
        <SettingsCard
          icon="sparkle"
          title="Enviar feedback geral"
          description="Avalie livremente sua experiência — qualquer opinião sincera (positiva ou crítica) ajuda a evoluir o NIX."
        >
          <View class="gap-2.5">
            {renderStarPicker(
              "Avaliação geral (opcional, 1 a 5 estrelas)",
              () => generalForm().overallStars,
              (overallStars) => generalForm.update((f) => ({ ...f, overallStars })),
              "nix-fb-overall-star",
            )}

            <View class="gap-1 pt-1">
              <Text class="text-[11px] font-semibold text-muted-foreground">
                AVALIAR POR ASPECTO (TOTALMENTE OPCIONAL)
              </Text>
              <Each of={FEEDBACK_RATING_ASPECTS}>{(asp) =>
                renderStarPicker(
                  asp().label,
                  () => generalForm().aspectStars[asp().id] ?? 0,
                  (n) =>
                    generalForm.update((f) => ({
                      ...f,
                      aspectStars: { ...f.aspectStars, [asp().id as FeedbackRatingAspectId]: n },
                    })),
                  `nix-fb-asp-${asp().id}`,
                )
              }</Each>
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">O que você mais gostou?</Text>
              <Input
                testID="nix-fb-liked"
                value={generalForm().likedMost}
                maxLength={800}
                placeholder="Conte o que funcionou bem para você"
                onChange={(ev) => generalForm.update((f) => ({ ...f, likedMost: ev.value }))}
                class="min-h-12 rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">O que podemos melhorar?</Text>
              <Input
                testID="nix-fb-improve"
                value={generalForm().canImprove}
                maxLength={800}
                placeholder="Onde o NIX ainda pode ficar melhor?"
                onChange={(ev) => generalForm.update((f) => ({ ...f, canImprove: ev.value }))}
                class="min-h-12 rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground"
              />
            </View>

            {renderTechnicalFieldToggles(
              () => generalForm().includeTechnicalInfo,
              (v) => generalForm.update((f) => ({ ...f, includeTechnicalInfo: v })),
              () => generalForm().technicalFields,
              (k, v) =>
                generalForm.update((f) => ({
                  ...f,
                  technicalFields: { ...f.technicalFields, [k]: v },
                })),
            )}

            <View class="gap-2 pt-1">
              <ActionButton
                testID="nix-fb-general-prepare"
                compact={true}
                kind="primary"
                label="Revisar e preparar feedback"
                onPress={handlePrepareGeneral}
              />
              <ActionButton
                compact={true}
                kind="quiet"
                label="Salvar rascunho offline"
                onPress={handleSaveCurrentDraft}
              />
            </View>
          </View>
        </SettingsCard>
      </If>

      {/* 4. PROGRAMA DE COMPATIBILIDADE COMUNITÁRIA */}
      <If when={activeTab() === "compatibility"}>
        <SettingsCard
          icon="sliders"
          title="Programa de Compatibilidade Comunitária"
          description="Ajude a ampliar o COMPATIBILITY.md relatando como o NIX (NPU ou Universal) se comportou no seu aparelho. Relatos comunitários são sempre diferenciados de testes oficiais."
        >
          <View class="gap-2.5">
            <View class="flex-row flex-wrap gap-2">
              <ActionButton
                testID="nix-fb-compat-prefill"
                compact={true}
                kind="quiet"
                label="Preencher dados detectados deste aparelho (somente leitura)"
                onPress={prefillCompatFromHardware}
              />
            </View>

            <View class="flex-row flex-wrap gap-2">
              <View class="flex-1 min-w-36 gap-1">
                <Text class="text-xs font-semibold text-foreground">Fabricante *</Text>
                <Input
                  testID="nix-fb-compat-mfg"
                  value={compatForm().manufacturer}
                  placeholder="Ex.: Samsung, Motorola, Xiaomi"
                  onChange={(ev) => compatForm.update((f) => ({ ...f, manufacturer: ev.value }))}
                  class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                />
              </View>
              <View class="flex-1 min-w-36 gap-1">
                <Text class="text-xs font-semibold text-foreground">Modelo exato *</Text>
                <Input
                  testID="nix-fb-compat-model"
                  value={compatForm().exactModel}
                  placeholder="Ex.: SM-S918B, Edge 40"
                  onChange={(ev) => compatForm.update((f) => ({ ...f, exactModel: ev.value }))}
                  class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                />
              </View>
            </View>

            <View class="flex-row flex-wrap gap-2">
              <View class="flex-1 min-w-36 gap-1">
                <Text class="text-xs font-semibold text-foreground">Processador / Chipset</Text>
                <Input
                  value={compatForm().chipset}
                  placeholder="Ex.: Snapdragon 8 Gen 2, Dimensity 8020"
                  onChange={(ev) => compatForm.update((f) => ({ ...f, chipset: ev.value }))}
                  class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                />
              </View>
            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Sistema (Android) e RAM física</Text>
              <View class="flex-row flex-wrap gap-2">
                <View class="flex-1 min-w-36">
                  <Input
                    value={compatForm().androidVersion}
                    placeholder="Ex.: Android 15"
                    onChange={(ev) => compatForm.update((f) => ({ ...f, androidVersion: ev.value }))}
                    class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                  />
                </View>
                <View class="flex-1 min-w-36">
                  <Input
                    value={compatForm().physicalRam}
                    placeholder="Ex.: 12 GB"
                    onChange={(ev) => compatForm.update((f) => ({ ...f, physicalRam: ev.value }))}
                    class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                  />
                </View>
              </View>
            </View>
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Resultado geral</Text>
              <SelectField
                compact={true}
                testID="nix-fb-compat-outcome"
                accessibilityLabel="Resultado geral de compatibilidade"
                value={compatForm().outcome}
                items={(Object.keys(COMPATIBILITY_OUTCOME_LABELS) as CompatibilityOutcome[]).map((k) => ({
                  value: k,
                  title: COMPATIBILITY_OUTCOME_LABELS[k],
                }))}
                onChange={(v) => compatForm.update((f) => ({ ...f, outcome: v as CompatibilityOutcome }))}
              />
            </View>

            <View class="flex-row flex-wrap gap-2">
              <View class="flex-1 min-w-36 gap-1">
                <Text class="text-xs font-semibold text-foreground">Modelo de IA utilizado</Text>
                <Input
                  value={compatForm().aiModelUsed}
                  placeholder="Ex.: Qwen3-4B-Q4_0"
                  onChange={(ev) => compatForm.update((f) => ({ ...f, aiModelUsed: ev.value }))}
                  class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                />
              </View>
              <View class="flex-1 min-w-36 gap-1">
                <Text class="text-xs font-semibold text-foreground">Backend ativo</Text>
                <Input
                  value={compatForm().activeBackend}
                  placeholder="Ex.: NPU HTP0 / CPU ARM64"
                  onChange={(ev) => compatForm.update((f) => ({ ...f, activeBackend: ev.value }))}
                  class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                />
              </View>
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Inferência, Voz, Audição e Visão (opcional)</Text>
              <Input
                value={compatForm().inferenceResult}
                placeholder="Ex.: Chat OK, Whisper OK, Piper OK, Visão não testada"
                onChange={(ev) => compatForm.update((f) => ({ ...f, inferenceResult: ev.value }))}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="gap-1">
              <Text class="text-xs font-semibold text-foreground">Desempenho observado e problemas encontrados (opcional)</Text>
              <Input
                value={compatForm().problemsFound}
                placeholder="Velocidade aproximada, travamentos ou erros observados"
                onChange={(ev) => compatForm.update((f) => ({ ...f, problemsFound: ev.value }))}
                class="min-h-12 rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground"
              />
            </View>

            <View class="gap-2 pt-1">
              <ActionButton
                testID="nix-fb-compat-prepare"
                compact={true}
                kind="primary"
                label="Revisar e preparar relato"
                onPress={handlePrepareCompat}
              />
              <ActionButton
                compact={true}
                kind="quiet"
                label="Salvar rascunho offline"
                onPress={handleSaveCurrentDraft}
              />
            </View>
          </View>
        </SettingsCard>
      </If>

      {/* 5. PROBLEMAS CONHECIDOS */}
      <If when={activeTab() === "known_issues"}>
        <SettingsCard
          icon="shield"
          title="Problemas conhecidos"
          description="Consulta transparente de limitações documentadas e issues públicas do repositório oficial (com cache local e sem credenciais)."
        >
          <View class="gap-2.5">
            <View class="flex-row flex-wrap items-center gap-2">
              <ActionButton
                testID="nix-fb-refresh-known"
                compact={true}
                kind="quiet"
                disabled={nixPublicIssuesLoading()}
                label={nixPublicIssuesLoading() ? "Atualizando do GitHub…" : "Consultar issues públicas (opcional)"}
                onPress={() => void refreshPublicKnownIssues()}
              />
              <ActionButton
                compact={true}
                kind="quiet"
                label="Abrir no GitHub"
                onPress={() => void openUrl(NIX_FEEDBACK_FILTER_URLS.knownIssues).catch(() => {})}
              />
            </View>
            <If when={Boolean(nixPublicIssuesError())}>
              <Text class="text-sm text-muted-foreground">{nixPublicIssuesError()}</Text>
            </If>

            <View class="gap-2">
              <Each of={allKnownIssues()}>{(issue) => (
                <View class="rounded-xl border border-border p-3 gap-1">
                  <Text class="text-xs font-semibold text-foreground">{issue().title}</Text>
                  <Text class="text-[11px] font-semibold text-muted-foreground">
                    {`${KNOWN_ISSUE_STATUS_LABELS[issue().status]} · ${issue().edition} · ${issue().affectedVersion}`}
                  </Text>
                  <Text class="text-sm text-muted-foreground">{issue().summary}</Text>
                  <View class="pt-1">
                    <ActionButton
                      compact={true}
                      kind="quiet"
                      label="Abrir relato original"
                      onPress={() => void openUrl(issue().url).catch(() => {})}
                    />
                  </View>
                </View>
              )}</Each>
            </View>
          </View>
        </SettingsCard>
      </If>

      {/* 6. ACOMPANHAR RELATOS & RASCUNHOS OFFLINE */}
      <If when={activeTab() === "track"}>
        <SettingsCard
          icon="folder"
          title="Acompanhar relatos no GitHub"
          description="Links oficiais filtrados para acompanhar o andamento das investigações e correções."
        >
          <View class="flex-row flex-wrap gap-2">
            <ActionButton
              compact={true}
              kind="primary"
              label="Todos os relatos"
              onPress={() => void openUrl(NIX_FEEDBACK_FILTER_URLS.all).catch(() => {})}
            />
            <ActionButton
              compact={true}
              kind="quiet"
              label="Bugs abertos"
              onPress={() => void openUrl(NIX_FEEDBACK_FILTER_URLS.openBugs).catch(() => {})}
            />
            <ActionButton
              compact={true}
              kind="quiet"
              label="Sugestões"
              onPress={() => void openUrl(NIX_FEEDBACK_FILTER_URLS.suggestions).catch(() => {})}
            />
            <ActionButton
              compact={true}
              kind="quiet"
              label="Relatos de compatibilidade"
              onPress={() => void openUrl(NIX_FEEDBACK_FILTER_URLS.compatibility).catch(() => {})}
            />
            <ActionButton
              compact={true}
              kind="quiet"
              label="Problemas corrigidos"
              onPress={() => void openUrl(NIX_FEEDBACK_FILTER_URLS.fixed).catch(() => {})}
            />
          </View>
        </SettingsCard>

        <SettingsCard
          icon="folder"
          title={`Rascunhos salvos offline (${nixFeedbackDrafts().length})`}
          description="Rascunhos ficam guardados apenas no aparelho e nunca são enviados automaticamente quando a internet voltar."
        >
          <If
            when={nixFeedbackDrafts().length > 0}
            else={
              <Text class="text-sm text-muted-foreground">
                Nenhum rascunho salvo ainda. Você pode escrever qualquer relato offline e salvar para retomar depois.
              </Text>
            }
          >
            <View class="gap-2">
              <Each of={nixFeedbackDrafts()}>{(draft) => (
                <View class="rounded-xl border border-border p-3 gap-1.5">
                  <Text class="text-xs font-semibold text-foreground">{draft().title}</Text>
                  <Text class="text-[11px] text-muted-foreground">
                    {`Rascunho local (${draft().kind}) — ainda não enviado ao desenvolvedor`}
                  </Text>
                  <View class="flex-row flex-wrap gap-2">
                    <ActionButton
                      compact={true}
                      kind="primary"
                      label="Retomar / Editar"
                      onPress={() => handleResumeDraft(draft())}
                    />
                    <ActionButton
                      compact={true}
                      kind="quiet"
                      label="Excluir"
                      onPress={() => {
                        nixFeedbackDraftStore.deleteDraft(draft().id);
                        statusBanner.set("Rascunho local removido.");
                      }}
                    />
                  </View>
                </View>
              )}</Each>
            </View>
          </If>
        </SettingsCard>
      </If>

      {/* 7. ACESSAR O PROJETO NO GITHUB */}
      <If when={activeTab() === "github"}>
        <SettingsCard
          icon="sparkle"
          title="Código do NIX & Amber"
          description="Código-fonte, releases oficiais (NPU & Universal), matriz de compatibilidade, guias e templates de contribuição."
        >
          <View class="gap-2">
            <Text class="text-sm text-muted-foreground">{NIX_FEEDBACK_REPO_URL}</Text>
            <View class="flex-row flex-wrap gap-2">
              <ActionButton
                testID="nix-fb-open-repo"
                compact={true}
                kind="primary"
                label="Abrir repositório no GitHub"
                onPress={() => void openUrl(NIX_FEEDBACK_REPO_URL).catch(() => {})}
              />
              <ActionButton
                compact={true}
                kind="quiet"
                label="Abrir templates de Issues"
                onPress={() => void openUrl(NIX_FEEDBACK_NEW_ISSUE_CHOOSER_URL).catch(() => {})}
              />
              <ActionButton
                compact={true}
                kind="quiet"
                label="Ver Releases oficiais"
                onPress={() => void openUrl(NIX_GITHUB_RELEASES_URL).catch(() => {})}
              />
            </View>
          </View>
        </SettingsCard>
      </If>
    </View>
  );
}
