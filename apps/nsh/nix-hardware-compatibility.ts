/**
 * NIX Hardware Compatibility Detector — Detecção real de hardware e compatibilidade das duas edições
 * (NIX.AI NPU vs NIX.AI Universal).
 *
 * Princípios técnicos:
 * - Nunca inventa dados indisponíveis (campos ausentes retornam null / "Indisponível").
 * - Nunca confunde RAM Plus / swap com memória RAM física.
 * - Nunca declara compatibilidade NPU apenas pelo nome comercial do processador ou pela existência
 *   de "IA" no celular; exige verificação real de ABI ARM64, bibliotecas nativas e driver/runtime HTP.
 * - Diferencia explicitamente dispositivos testados (Galaxy S23 Ultra / Snapdragon 8 Gen 2 / Hexagon HTP v73)
 *   de dispositivos apenas teoricamente compatíveis ou incompatíveis.
 */

export type NixEdition = "npu" | "universal";

export type HardwareCompatibilityLevel =
  | "tested_compatible"
  | "theoretical_compatible"
  | "incompatible"
  | "universal_ready";

export const NIX_GITHUB_REPO_URL =
  "https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop";
export const NIX_GITHUB_RELEASES_URL = `${NIX_GITHUB_REPO_URL}/releases`;

export const NIX_NPU_PACKAGE_ID = "com.nixdesk.app.nora";
export const NIX_UNIVERSAL_PACKAGE_ID = "com.nixdesk.app.nora.universal";

export interface HardwareProbeInput {
  readonly edition?: NixEdition | string | null;
  readonly packageName?: string | null;
  readonly deviceManufacturer?: string | null;
  readonly deviceModel?: string | null;
  readonly deviceBoard?: string | null;
  readonly deviceHardware?: string | null;
  readonly socModel?: string | null;
  readonly socManufacturer?: string | null;
  readonly primaryAbi?: string | null;
  readonly cpuArch?: string | null;
  readonly androidRelease?: string | null;
  readonly androidSdk?: number | null;
  /** Memória RAM física total em MB (ActivityManager.MemoryInfo.totalMem — exclui RAM Plus/swap). */
  readonly ramTotalMb?: number | null;
  readonly ramAvailMb?: number | null;
  readonly storageTotalGb?: number | null;
  readonly storageAvailGb?: number | null;
  readonly gpuModel?: string | null;
  readonly backendOpenClAvailable?: boolean | null;
  readonly backendVulkanAvailable?: boolean | null;
  readonly backendCdspRpcLibPresent?: boolean | null;
  readonly backendHexagonRpcAvailable?: boolean | null;
  readonly backendHexagonBundled?: boolean | null;
  readonly backendHexagonHtpV73Bundled?: boolean | null;
  readonly backendOpenClBundled?: boolean | null;
  readonly backendUniversalCpuBundled?: boolean | null;
  readonly backendLlamaBundled?: boolean | null;
  /** Backend efetivamente inicializado pelo motor residente (`HTP0`, `CPU`, `GPUOpenCL`). */
  readonly runtimeActiveBackend?: string | null;
  readonly runtimeFallbackReason?: string | null;
}

export interface HardwareCompatibilityReport {
  readonly edition: NixEdition;
  readonly editionName: "NIX.AI NPU" | "NIX.AI Universal" | "NIX & Amber";
  readonly packageId: string;
  readonly manufacturer: string | null;
  readonly model: string | null;
  readonly chipset: string | null;
  readonly cpuArch: string | null;
  readonly abi: string | null;
  readonly androidVersion: string | null;
  readonly physicalRamMb: number | null;
  readonly availableRamMb: number | null;
  readonly storageAvailGb: number | null;
  readonly gpu: string | null;
  readonly availableApis: readonly string[];
  readonly detectedNpuBackend: string;
  readonly npuCompatible: boolean;
  readonly compatibilityLevel: HardwareCompatibilityLevel;
  readonly compatibilityLabel: string;
  readonly activeExecutionBackend: string;
  readonly selectableBackends: readonly ("auto" | "HTP0" | "GPUOpenCL" | "CPU")[];
  readonly shouldShowIncompatibleNotice: boolean;
  readonly incompatibleHeadline: string | null;
  readonly incompatibleReason: string | null;
  readonly recommendedDownloadsUrl: string;
  readonly cpuFallbackAvailable: boolean;
  readonly meetsMinimumRequirements: boolean;
  readonly minimumRequirementIssues: readonly string[];
}

export function resolveEditionFromPackageId(packageId?: string | null): NixEdition {
  if (typeof packageId === "string" && packageId.trim().endsWith(".universal")) {
    return "universal";
  }
  return "npu";
}

export function editionDisplayName(edition: NixEdition): "NIX.AI NPU" | "NIX.AI Universal" {
  return edition === "universal" ? "NIX.AI Universal" : "NIX.AI NPU";
}

function cleanStr(v?: string | null): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length > 0 && t.toLowerCase() !== "unknown" ? t : null;
}

function isArm64Abi(abi: string | null, cpuArch: string | null): boolean {
  if (abi && /arm64/i.test(abi)) return true;
  if (!abi && cpuArch && /aarch64|arm64/i.test(cpuArch)) return true;
  return false;
}

/**
 * Avalia compatibilidade real do dispositivo para NIX.AI NPU ou NIX.AI Universal.
 * - Exige verificações reais de ABI, bibliotecas nativas e runtime/driver Hexagon HTP v73.
 * - Não realiza benchmarks pesados; não exige root; nunca inventa sensores ou dados ausentes.
 */
export function evaluateHardwareCompatibility(
  input: HardwareProbeInput,
): HardwareCompatibilityReport {
  const pkg = cleanStr(input.packageName) ??
    (input.edition === "universal" ? NIX_UNIVERSAL_PACKAGE_ID : NIX_NPU_PACKAGE_ID);
  const edition: NixEdition =
    input.edition === "universal" || input.edition === "npu"
      ? input.edition
      : resolveEditionFromPackageId(pkg);
  const adaptive = pkg === "com.nixdesk.app.duo.universal";
  const editionName = adaptive ? "NIX & Amber" : editionDisplayName(edition);

  const manufacturer = cleanStr(input.deviceManufacturer);
  const model = cleanStr(input.deviceModel);
  const soc = cleanStr(input.socModel);
  const board = cleanStr(input.deviceBoard);
  const hw = cleanStr(input.deviceHardware);
  const chipset = soc ?? (hw && board && hw !== board ? `${hw} (${board})` : hw ?? board);
  const abi = cleanStr(input.primaryAbi);
  const cpuArch = cleanStr(input.cpuArch);
  const androidVersion = cleanStr(input.androidRelease)
    ? `Android ${cleanStr(input.androidRelease)}${typeof input.androidSdk === "number" ? ` (API ${input.androidSdk})` : ""}`
    : (typeof input.androidSdk === "number" ? `API ${input.androidSdk}` : null);

  const physicalRamMb =
    typeof input.ramTotalMb === "number" && Number.isFinite(input.ramTotalMb) && input.ramTotalMb > 0
      ? Math.round(input.ramTotalMb)
      : null;
  const availableRamMb =
    typeof input.ramAvailMb === "number" && Number.isFinite(input.ramAvailMb) && input.ramAvailMb >= 0
      ? Math.round(input.ramAvailMb)
      : null;
  const storageAvailGb =
    typeof input.storageAvailGb === "number" && Number.isFinite(input.storageAvailGb) && input.storageAvailGb >= 0
      ? Number(input.storageAvailGb.toFixed(1))
      : null;
  const gpu = cleanStr(input.gpuModel);

  const arm64 = isArm64Abi(abi, cpuArch);
  const sdkOk = typeof input.androidSdk !== "number" || input.androidSdk >= 26;
  const minIssues: string[] = [];
  if (abi && !arm64) {
    minIssues.push(`Arquitetura ABI ${abi} não suportada (requer arm64-v8a).`);
  }
  if (!sdkOk) {
    minIssues.push(`Android API ${input.androidSdk} abaixo do mínimo suportado (Android 8.0 / API 26).`);
  }
  if (physicalRamMb !== null && physicalRamMb < 3500) {
    minIssues.push(`RAM física (${(physicalRamMb / 1024).toFixed(1)} GB) abaixo do mínimo recomendado (4 GB).`);
  }

  const availableApis: string[] = [];
  if (arm64) availableApis.push("ARM64 CPU (llama.cpp)");
  if (input.backendVulkanAvailable) availableApis.push("Vulkan");
  if (input.backendOpenClAvailable) availableApis.push("OpenCL");
  if (input.backendHexagonRpcAvailable || input.backendCdspRpcLibPresent) {
    availableApis.push("Qualcomm FastRPC (libcdsprpc)");
  }

  const runtimeActive = cleanStr(input.runtimeActiveBackend);
  const htpRunningLive = Boolean(runtimeActive && /^HTP0/i.test(runtimeActive));
  const socText = `${soc ?? ""} ${board ?? ""} ${hw ?? ""} ${input.socManufacturer ?? ""}`.toLowerCase();
  const isQualcomm = /qcom|qualcomm|sm8|sm7|snapdragon|kalama|taro|pineapple|sun|waipio/.test(socText);
  const isS23Reference =
    Boolean(model && /sm-s918/i.test(model)) ||
    /sm8550|kalama/.test(socText);
  const isNonQualcommNpu = /exynos|s5e|tensor|gs\d{3}|mediatek|mt6\d{3}|dimensity|helio|kirin|unisoc/.test(socText);

  const hexagonRuntimeBundled = Boolean(
    input.backendHexagonBundled && input.backendHexagonHtpV73Bundled,
  );
  const hasFastRpc = Boolean(input.backendHexagonRpcAvailable || input.backendCdspRpcLibPresent);
  const cpuFallbackAvailable = Boolean(
    input.backendLlamaBundled !== false && (input.backendUniversalCpuBundled !== false || arm64),
  );

  // Edição Universal: não depende de NPU Hexagon; inicia sempre de forma segura em CPU (+ GPU compatível se disponível)
  if (edition === "universal") {
    const htp = adaptive && (htpRunningLive || (arm64 && isS23Reference && hasFastRpc && hexagonRuntimeBundled && !input.runtimeFallbackReason));
    const activeBackend = runtimeActive ?? (htp ? "Automático · NPU e CPU" : "CPU ARM64");
    const selectable: ("auto" | "HTP0" | "GPUOpenCL" | "CPU")[] =
      htp ? ["auto", "CPU", "HTP0"] : !adaptive && input.backendOpenClBundled && input.backendOpenClAvailable
        ? ["auto", "CPU", "GPUOpenCL"]
        : ["auto", "CPU"];
    return {
      edition: "universal",
      editionName,
      packageId: pkg,
      manufacturer,
      model,
      chipset,
      cpuArch,
      abi,
      androidVersion,
      physicalRamMb,
      availableRamMb,
      storageAvailGb,
      gpu,
      availableApis,
      detectedNpuBackend: htp ? "Hexagon v73" : "CPU ARM64",
      npuCompatible: htp,
      compatibilityLevel: minIssues.length === 0 ? "universal_ready" : "incompatible",
      compatibilityLabel:
        minIssues.length === 0
          ? (adaptive ? (htp ? "Automático · Hexagon v73 e CPU" : "Automático · CPU ARM64") : "Compatível (Edição Universal · CPU ARM64)")
          : "Abaixo dos requisitos mínimos",
      activeExecutionBackend: activeBackend,
      selectableBackends: selectable,
      shouldShowIncompatibleNotice: false,
      incompatibleHeadline: null,
      incompatibleReason: minIssues.length > 0 ? minIssues.join(" ") : null,
      recommendedDownloadsUrl: NIX_GITHUB_RELEASES_URL,
      cpuFallbackAvailable,
      meetsMinimumRequirements: minIssues.length === 0,
      minimumRequirementIssues: minIssues,
    };
  }

  // Edição NPU: exige ABI ARM64 + libs Hexagon HTP v73 + driver/runtime Qualcomm FastRPC real (ou HTP0 já ativo)
  let compatibilityLevel: HardwareCompatibilityLevel = "incompatible";
  let compatibilityLabel = "Incompatível com o backend NPU (Hexagon HTP v73)";
  let detectedNpuBackend = "Nenhum backend Hexagon HTP v73 compatível detectado";
  let incompatibleReason: string | null = null;

  if (!arm64) {
    incompatibleReason = `Arquitetura ${abi ?? cpuArch ?? "desconhecida"} não é compatível com o runtime ARM64 Hexagon HTP v73.`;
  } else if (!hexagonRuntimeBundled) {
    incompatibleReason = "Bibliotecas nativas do backend Qualcomm Hexagon HTP v73 ausentes nesta compilação.";
  } else if (htpRunningLive) {
    compatibilityLevel = isS23Reference ? "tested_compatible" : "theoretical_compatible";
    compatibilityLabel = isS23Reference
      ? "Testado e funcional (Hexagon HTP v73)"
      : "HTP0 inicializado em execução (chipset não certificado na matriz de referência)";
    detectedNpuBackend = `Qualcomm Hexagon HTP v73 (${runtimeActive})`;
  } else if (isNonQualcommNpu || !hasFastRpc) {
    incompatibleReason = isNonQualcommNpu
      ? `O processador detectado (${chipset ?? "não-Qualcomm"}) não utiliza Qualcomm Hexagon HTP v73; aceleradores Exynos, MediaTek e Google Tensor não são compatíveis com o backend NPU desta edição.`
      : "Driver Qualcomm FastRPC (libcdsprpc.so) não encontrado neste dispositivo. O backend NPU Hexagon HTP v73 não pode ser inicializado.";
  } else if (input.runtimeFallbackReason && /HTP0 indisponível|falhou/i.test(input.runtimeFallbackReason)) {
    incompatibleReason = `A inicialização real do backend Hexagon HTP v73 falhou neste aparelho (${input.runtimeFallbackReason}).`;
  } else if (isS23Reference && hasFastRpc) {
    compatibilityLevel = "tested_compatible";
    compatibilityLabel = "Testado e funcional (Galaxy S23 Ultra · Snapdragon 8 Gen 2 · Hexagon HTP v73)";
    detectedNpuBackend = "Qualcomm Hexagon HTP v73 (FastRPC disponível)";
  } else if (isQualcomm && hasFastRpc) {
    compatibilityLevel = "theoretical_compatible";
    compatibilityLabel = "Compatibilidade teórica (Qualcomm com FastRPC — não validado em silício para HTP v73)";
    detectedNpuBackend = "Qualcomm FastRPC detectado (compatibilidade HTP v73 não garantida)";
  } else {
    incompatibleReason = "Não foi possível confirmar um acelerador Qualcomm Hexagon HTP v73 compatível neste dispositivo.";
  }

  const npuCompatible =
    compatibilityLevel === "tested_compatible" || compatibilityLevel === "theoretical_compatible";
  const shouldShowIncompatibleNotice = !npuCompatible;
  const selectableBackends: ("auto" | "HTP0" | "GPUOpenCL" | "CPU")[] = npuCompatible
    ? ["auto", "HTP0", "CPU", "GPUOpenCL"]
    : ["CPU"];

  return {
    edition: "npu",
    editionName,
    packageId: pkg,
    manufacturer,
    model,
    chipset,
    cpuArch,
    abi,
    androidVersion,
    physicalRamMb,
    availableRamMb,
    storageAvailGb,
    gpu,
    availableApis,
    detectedNpuBackend,
    npuCompatible,
    compatibilityLevel,
    compatibilityLabel,
    activeExecutionBackend: runtimeActive ?? (npuCompatible ? "HTP0 (Hexagon v73)" : "CPU (fallback)"),
    selectableBackends,
    shouldShowIncompatibleNotice,
    incompatibleHeadline: shouldShowIncompatibleNotice
      ? "Este dispositivo não possui aceleração neural compatível com esta edição do NIX.AI. Recomendamos utilizar a edição Universal."
      : null,
    incompatibleReason,
    recommendedDownloadsUrl: NIX_GITHUB_RELEASES_URL,
    cpuFallbackAvailable,
    meetsMinimumRequirements: minIssues.length === 0,
    minimumRequirementIssues: minIssues,
  };
}
