/**
 * Diagnóstico completo dos componentes neurais locais do NIX.AI (Galaxy S23 Ultra ARM64).
 *
 * Estados oficiais:
 * - installed: pacote presente e reconhecido no armazenamento do aparelho.
 * - awaiting_validation: pacote verificado via SHA-256 no notebook, aguardando validação elétrica
 *   do módulo de alimentação (`NIX_POWER_MODULE_VALIDATED=1`) antes da transferência ao S23 Ultra.
 * - available_for_install: disponível para transferência/instalação quando a trava estiver liberada.
 * - incompatible: biblioteca nativa ARM64 requerida ausente ou incompatível.
 * - missing: ausente no dispositivo e sem confirmação de staging.
 */

export type NeuralComponentCategory = "hearing" | "voice" | "vision";

export type NeuralComponentStatus =
  | "installed"
  | "missing"
  | "incompatible"
  | "available_for_install"
  | "awaiting_validation";

export interface NeuralComponentSpec {
  readonly id: string;
  readonly name: string;
  readonly category: NeuralComponentCategory;
  readonly role: string;
  readonly relativePath: string;
  readonly requiredNativeLib: string;
  readonly expectedSha256Prefix?: string;
  readonly expectedBytes?: number;
  readonly stagedOnHostVerified: boolean;
}

export interface NeuralComponentDiagnostic {
  readonly spec: NeuralComponentSpec;
  readonly status: NeuralComponentStatus;
  readonly statusLabel: string;
  readonly detail: string;
}

export interface NeuralDiagnosticInput {
  readonly installedHearingModels: readonly string[];
  readonly installedVoiceModels: readonly string[];
  readonly mmprojFile?: string | null;
  readonly visionSupported?: boolean;
  readonly sherpaJniAvailable?: boolean;
  readonly llamaBundled?: boolean;
  /** Mantém a trava elétrica em false por padrão até confirmação explícita. */
  readonly powerModuleValidated?: boolean;
}

export const NIX_NEURAL_COMPONENTS: readonly NeuralComponentSpec[] = [
  {
    id: "whisper_base_int8",
    name: "Whisper Base INT8",
    category: "hearing",
    role: "Reconhecimento de fala offline em português brasileiro (STT)",
    relativePath: "models/hearing/whisper-int8/base-encoder.int8.onnx",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "0b8fb1304b610997",
    expectedBytes: 29120534,
    stagedOnHostVerified: true,
  },
  {
    id: "silero_vad_v5",
    name: "Silero VAD v5",
    category: "hearing",
    role: "Detecção neural de início e fim de fala",
    relativePath: "models/hearing/silero_vad.onnx",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "6b99cbfd39246b67",
    expectedBytes: 2313101,
    stagedOnHostVerified: true,
  },
  {
    id: "sherpa_kws",
    name: "Sherpa ONNX KWS",
    category: "hearing",
    role: "Detecção offline da palavra de ativação NIX (PT-BR)",
    relativePath: "models/hearing/kws/encoder-epoch-13-avg-2-chunk-16-left-64.int8.onnx",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "408bbd740838c42d",
    expectedBytes: 4599656,
    stagedOnHostVerified: true,
  },
  {
    id: "piper_faber",
    name: "Piper Faber",
    category: "voice",
    role: "Voz neural offline PT-BR leve (pt_BR-faber-medium)",
    relativePath: "models/voice/vits-piper-pt_BR-faber-medium/pt_BR-faber-medium.onnx",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "956b4f1733903891",
    expectedBytes: 63201457,
    stagedOnHostVerified: true,
  },
  {
    id: "piper_cadu",
    name: "Piper Cadu",
    category: "voice",
    role: "Voz neural offline PT-BR leve (pt_BR-cadu-medium)",
    relativePath: "models/voice/vits-piper-pt_BR-cadu-medium/pt_BR-cadu-medium.onnx",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "b6318f52e2c7ed8a",
    expectedBytes: 62950207,
    stagedOnHostVerified: true,
  },
  {
    id: "kokoro_int8",
    name: "Kokoro INT8",
    category: "voice",
    role: "Motor TTS neural expressivo multi-idioma (Kokoro-82M INT8)",
    relativePath: "models/voice/kokoro-int8-multi-lang-v1_0/model.int8.onnx",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "75635ea3b85a32d0",
    expectedBytes: 114202993,
    stagedOnHostVerified: true,
  },
  {
    id: "kokoro_voice_dora",
    name: "Voz Dora (pf_dora)",
    category: "voice",
    role: "Voz feminina PT-BR no banco voices.bin do Kokoro INT8",
    relativePath: "models/voice/kokoro-int8-multi-lang-v1_0/voices.bin",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "1c5a5b983d3d50d8",
    expectedBytes: 28200960,
    stagedOnHostVerified: true,
  },
  {
    id: "kokoro_voice_alex",
    name: "Voz Alex (pm_alex)",
    category: "voice",
    role: "Voz masculina PT-BR no banco voices.bin do Kokoro INT8",
    relativePath: "models/voice/kokoro-int8-multi-lang-v1_0/voices.bin",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "1c5a5b983d3d50d8",
    expectedBytes: 28200960,
    stagedOnHostVerified: true,
  },
  {
    id: "kokoro_voice_santa",
    name: "Voz Santa (pm_santa)",
    category: "voice",
    role: "Voz grave PT-BR no banco voices.bin do Kokoro INT8",
    relativePath: "models/voice/kokoro-int8-multi-lang-v1_0/voices.bin",
    requiredNativeLib: "libsherpa-onnx-c-api.so",
    expectedSha256Prefix: "1c5a5b983d3d50d8",
    expectedBytes: 28200960,
    stagedOnHostVerified: true,
  },
  {
    id: "mmproj_gemma4_e4b",
    name: "Projetor Visual Gemma 4 E4B (mmproj)",
    category: "vision",
    role: "Projetor multimodal Q8_0 compatível com Gemma 4 E4B IT",
    relativePath: "models/mmproj-gemma-4-E4B-it-Q8_0.gguf",
    requiredNativeLib: "libmtmd.so",
    expectedSha256Prefix: "9257f21a0f535820",
    expectedBytes: 559874848,
    stagedOnHostVerified: true,
  },
] as const;

export function neuralStatusLabel(status: NeuralComponentStatus): string {
  switch (status) {
    case "installed":
      return "Instalado";
    case "awaiting_validation":
      return "Aguardando validação";
    case "available_for_install":
      return "Disponível para instalação";
    case "incompatible":
      return "Incompatível";
    case "missing":
      return "Ausente";
  }
}

function isSpecInstalled(spec: NeuralComponentSpec, input: NeuralDiagnosticInput): boolean {
  const hearing = input.installedHearingModels;
  const voice = input.installedVoiceModels;
  switch (spec.id) {
    case "whisper_base_int8":
      return hearing.some((m) => /whisper|stt/i.test(m));
    case "silero_vad_v5":
      return hearing.some((m) => /silero|vad/i.test(m));
    case "sherpa_kws":
      return hearing.some((m) => /kws|zipformer|wake/i.test(m));
    case "piper_faber":
      return voice.some((m) => /faber/i.test(m));
    case "piper_cadu":
      return voice.some((m) => /cadu/i.test(m));
    case "kokoro_int8":
    case "kokoro_voice_dora":
    case "kokoro_voice_alex":
    case "kokoro_voice_santa":
      return voice.some((m) => /kokoro/i.test(m));
    case "mmproj_gemma4_e4b":
      return Boolean(input.visionSupported || (input.mmprojFile && /mmproj/i.test(input.mmprojFile)));
    default:
      return false;
  }
}

export function evaluateNeuralComponents(
  input: NeuralDiagnosticInput,
): readonly NeuralComponentDiagnostic[] {
  const sherpaOk = input.sherpaJniAvailable !== false;
  const llamaOk = input.llamaBundled !== false;
  const powerValidated = Boolean(input.powerModuleValidated);

  return NIX_NEURAL_COMPONENTS.map((spec) => {
    const nativeCompatible = spec.category === "vision" ? llamaOk : sherpaOk;
    if (!nativeCompatible) {
      return {
        spec,
        status: "incompatible",
        statusLabel: neuralStatusLabel("incompatible"),
        detail: `Biblioteca nativa ${spec.requiredNativeLib} ausente ou incompatível nesta compilação.`,
      };
    }

    if (isSpecInstalled(spec, input)) {
      return {
        spec,
        status: "installed",
        statusLabel: neuralStatusLabel("installed"),
        detail: `Reconhecido localmente em ${spec.relativePath}.`,
      };
    }

    if (spec.stagedOnHostVerified && !powerValidated) {
      return {
        spec,
        status: "awaiting_validation",
        statusLabel: neuralStatusLabel("awaiting_validation"),
        detail: `SHA-256 validado no notebook; transferência bloqueada até confirmação da validação elétrica (NIX_POWER_MODULE_VALIDATED=1).`,
      };
    }

    if (spec.stagedOnHostVerified && powerValidated) {
      return {
        spec,
        status: "available_for_install",
        statusLabel: neuralStatusLabel("available_for_install"),
        detail: `Pronto para instalação offline em ${spec.relativePath} via scripts/s23/deploy-multimodal-packs.sh.`,
      };
    }

    return {
      spec,
      status: "missing",
      statusLabel: neuralStatusLabel("missing"),
      detail: `Arquivo ausente em ${spec.relativePath}.`,
    };
  });
}

export function summarizeNeuralDiagnostics(items: readonly NeuralComponentDiagnostic[]): {
  readonly total: number;
  readonly installed: number;
  readonly awaitingValidation: number;
  readonly availableForInstall: number;
  readonly incompatible: number;
  readonly missing: number;
} {
  let installed = 0;
  let awaitingValidation = 0;
  let availableForInstall = 0;
  let incompatible = 0;
  let missing = 0;
  for (const item of items) {
    if (item.status === "installed") installed++;
    else if (item.status === "awaiting_validation") awaitingValidation++;
    else if (item.status === "available_for_install") availableForInstall++;
    else if (item.status === "incompatible") incompatible++;
    else missing++;
  }
  return {
    total: items.length,
    installed,
    awaitingValidation,
    availableForInstall,
    incompatible,
    missing,
  };
}
