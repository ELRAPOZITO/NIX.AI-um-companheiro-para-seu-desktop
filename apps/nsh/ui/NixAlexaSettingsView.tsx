/**
 * Configurações do AmberDex — Arquitetura limpa de 1 ação por linha.
 *
 * Regras aplicadas:
 * - Espaçamento fixo de 24 px entre seções e 8 px entre título da seção (fora do card) e card.
 * - Máximo 1 botão primário preenchido na tela ("Abrir AmberDex").
 * - Padrão A (Navegação), Padrão B (Toggle) e Padrão C (Seletor simétrico em largura total).
 * - Todas as opções técnicas recolhidas em um único item "Avançado" no rodapé.
 *
 * Licença: GNU GPL-3.0-only (100% local-first, zero telemetria).
 */

import { platform, signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import type { NixLook } from "../nix-look";
import { ActionButton, SwitchRow, TextField } from "./Controls";
import {
  ConnectedCard,
  SettingsReveal,
  ConnectedSegmentPills,
  NavigationRowCard,
  SettingsSectionHeader,
} from "./SettingsControls";
import { duoThemeContext } from "./duo-theme";
import {
  addOrReplaceLocalWebhook,
  discoveredSatelliteHosts,
  dispatchLanSatelliteCommand,
  dispatchWakeControllerCommand,
  dockModeActive,
  localWebhookRules,
  removeLocalWebhook,
  satelliteConfig,
  satellitePingStatus,
  setActiveCharacter,
  smartDisplayConfig,
  updateSatelliteConfig,
  updateSmartDisplayConfig,
  wakeServiceStatus,
} from "../nix-alexa-runtime";
import { buildSherpaKeywordsText } from "../nix-smart-display";
import {
  nixPureBlackOled,
  setNixPureBlackOled,
} from "../nix-theme-runtime";
import { isPrivateLanUrl } from "../nix-fast-path";
import { normalizeSatelliteEndpoint } from "../nix-satellite-provider";

export function NixAlexaSettingsView(_props: { look?: NixLook } = {}) {
  const advancedOpen = signal(false);
  const webhookLabel = signal("");
  const webhookTriggers = signal("");
  const webhookUrl = signal("");
  const webhookNotice = signal("");
  const satHostDraft = signal(satelliteConfig().endpointUrl);
  const satTokenDraft = signal(satelliteConfig().lanToken);
  const satNotice = signal("");

  const duo = () => duoThemeContext();

  const listenAlways = () => smartDisplayConfig().allowWakeWordOnBattery;

  const setListenMode = (mode: "charging" | "always") => {
    const onlyCharging = mode === "charging";
    const allowBattery = mode === "always";
    updateSmartDisplayConfig({
      wakeWordOnlyWhileCharging: onlyCharging,
      allowWakeWordOnBattery: allowBattery,
    });
    if (smartDisplayConfig().alexaModeEnabled) {
      dispatchWakeControllerCommand({
        action: "start",
        onlyWhileCharging: onlyCharging,
        allowOnBattery: allowBattery,
        keywordsBuf: buildSherpaKeywordsText(smartDisplayConfig().wakeWordPhrases),
      });
    }
  };

  const toggleAlexaListening = (enabled: boolean) => {
    updateSmartDisplayConfig({ alexaModeEnabled: enabled });
    if (enabled) {
      dispatchWakeControllerCommand({
        action: "start",
        onlyWhileCharging: smartDisplayConfig().wakeWordOnlyWhileCharging,
        allowOnBattery: smartDisplayConfig().allowWakeWordOnBattery,
        keywordsBuf: buildSherpaKeywordsText(smartDisplayConfig().wakeWordPhrases),
      });
    } else {
      dispatchWakeControllerCommand({ action: "stop" });
    }
  };

  const wakeSubtitle = () => {
    if (!smartDisplayConfig().alexaModeEnabled) return 'Diga "Oi Amber" ou "Ei NIX"';
    if (!wakeServiceStatus().micPermissionGranted) return "Permita o microfone para ouvir";
    return wakeServiceStatus().listening
      ? 'Ouvindo "Oi Amber" ou "Ei NIX"'
      : "Ativo ao conectar na tomada";
  };

  const handleSaveWebhook = () => {
    const label = webhookLabel().trim();
    const triggers = webhookTriggers()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const url = webhookUrl().trim();
    if (!label || triggers.length === 0 || !isPrivateLanUrl(url)) {
      webhookNotice.set("Informe nome, frase e endereço da rede local.");
      return;
    }
    addOrReplaceLocalWebhook({
      id: `wh-${Date.now()}`,
      name: label,
      triggers,
      url,
      method: "POST",
    });
    webhookLabel.set("");
    webhookTriggers.set("");
    webhookUrl.set("");
    webhookNotice.set("Atalho salvo.");
  };

  const handleSaveSatellite = () => {
    const raw = satHostDraft().trim();
    const normalized = raw ? normalizeSatelliteEndpoint(raw) : "";
    if (raw && !normalized) {
      satNotice.set("Use apenas endereço da rede local.");
      return;
    }
    updateSatelliteConfig({ endpointUrl: normalized ?? "", lanToken: satTokenDraft().trim() });
    satNotice.set(normalized ? "Endereço salvo." : "Endereço limpo.");
  };

  return (
    <View testID="nix-alexa-settings" style={{ gap: 16, paddingBottom: 24 }}>
      {/* Único botão primário preenchido da tela (alinhado em largura total) */}
      <Button
        testID="amberdex-open-now"
        onPress={() => dockModeActive.set(true)}
        class="w-full rounded-full items-center justify-center active:opacity-80"
        style={{
          height: 48,
          backgroundColor: duo()?.accent ?? "#f7c3d6",
        }}
      >
        <Text
          style={{
            fontSize: 14,
            fontWeight: "500",
            color: duo()?.accentText ?? "#2f1120",
            numberOfLines: 1,
          }}
        >
          Abrir AmberDex
        </Text>
      </Button>

      {/* Seção 1 — Ativação por voz (Padrão B + Padrão C) */}
      <View>
        <SettingsSectionHeader title="Ativação por voz" />
        <View style={{ gap: 2 }}>
          <ConnectedCard position="top">
            <SwitchRow
              variant="bare"
              testID="amberdex-wake-toggle"
              label="Chamar por voz"
              description={wakeSubtitle()}
              checked={smartDisplayConfig().alexaModeEnabled}
              onChange={toggleAlexaListening}
            />
          </ConnectedCard>

          <ConnectedCard position="bottom">
            <ConnectedSegmentPills
              options={[
                {
                  id: "charging",
                  testID: "amberdex-when-charging",
                  label: "Só na tomada",
                  active: !listenAlways(),
                  onPress: () => setListenMode("charging"),
                },
                {
                  id: "always",
                  testID: "amberdex-when-always",
                  label: "Sempre",
                  active: listenAlways(),
                  onPress: () => setListenMode("always"),
                },
              ]}
            />
          </ConnectedCard>
        </View>
      </View>

      {/* Seção 2 — Personagem do AmberDex (Padrão C simétrico) */}
      <View>
        <SettingsSectionHeader title="Quem responde" />
        <ConnectedCard position="single">
          <ConnectedSegmentPills
            accentOverride={smartDisplayConfig().activeCharacter === "nix" ? "#cabaff" : "#f7c3d6"}
            accentTextOverride={smartDisplayConfig().activeCharacter === "nix" ? "#1d1236" : "#2f1120"}
            options={[
              {
                id: "amber",
                testID: "amberdex-char-amber",
                label: "Amber",
                active: smartDisplayConfig().activeCharacter !== "nix",
                onPress: () => setActiveCharacter("amber"),
              },
              {
                id: "nix",
                testID: "amberdex-char-nix",
                label: "NIX",
                active: smartDisplayConfig().activeCharacter === "nix",
                onPress: () => setActiveCharacter("nix"),
              },
            ]}
          />
        </ConnectedCard>
      </View>

      {/* Seção 3 — Modo mesa (Padrão A + Padrão B, estritamente 1 ação por linha) */}
      <View>
        <SettingsSectionHeader title="Modo mesa" />
        <View style={{ gap: 2 }}>
          <If when={platform.os === "android"}>
            <NavigationRowCard
              position="top"
              icon="palette"
              title="Protetor de tela ao carregar"
              subtitle="Abre sozinho ao conectar na tomada"
              onPress={() => dispatchWakeControllerCommand({ action: "openDreamSettings" })}
            />
            <NavigationRowCard
              position="middle"
              icon="sparkle"
              title="Assistente padrão"
              subtitle="Chame pelo botão lateral do celular"
              onPress={() => dispatchWakeControllerCommand({ action: "openAssistantSettings" })}
            />
          </If>

          <ConnectedCard position={platform.os === "android" ? "middle" : "top"}>
            <SwitchRow
              variant="bare"
              label="Modo noturno"
              description="Rosto sonolento entre 22h e 6h"
              checked={smartDisplayConfig().nightModeEnabled}
              onChange={(val) => updateSmartDisplayConfig({ nightModeEnabled: val })}
            />
          </ConnectedCard>

          <ConnectedCard position="bottom">
            <SwitchRow
              variant="bare"
              testID="amberdex-oled-toggle"
              label="Preto puro (OLED)"
              description="Fundo preto absoluto"
              checked={nixPureBlackOled()}
              onChange={(val) => setNixPureBlackOled(val)}
            />
          </ConnectedCard>
        </View>
      </View>

      {/* Rodapé — Avançado recolhido (1 item Padrão A) */}
      <View style={{ gap: 2 }}>
        <NavigationRowCard
          position={advancedOpen() ? "top" : "single"}
          icon="sliders"
          testID="amberdex-advanced-toggle"
          title="Avançado"
          subtitle="Proteção de tela, automação e PC na rede"
          expanded={advancedOpen()}
          onPress={() => advancedOpen.update((v) => !v)}
        />

        <If when={advancedOpen()}>
          <SettingsReveal>
            <ConnectedCard position="middle">
              <SwitchRow
                variant="bare"
                label="Proteção anti-burn-in"
                description="Desloca o relógio suavemente na tela"
                checked={smartDisplayConfig().oledPixelShiftEnabled}
                onChange={(val) => updateSmartDisplayConfig({ oledPixelShiftEnabled: val })}
              />
            </ConnectedCard>

            <ConnectedCard position="middle">
              <View style={{ gap: 12 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  Usar PC na rede Wi-Fi
                </Text>

                <ConnectedSegmentPills
                  options={[
                    {
                      id: "off",
                      label: "Desligado",
                      active: satelliteConfig().mode === "off",
                      onPress: () => updateSatelliteConfig({ mode: "off" }),
                    },
                    {
                      id: "prefer_lan",
                      label: "Priorizar PC",
                      active: satelliteConfig().mode === "prefer_lan",
                      onPress: () => updateSatelliteConfig({ mode: "prefer_lan" }),
                    },
                    {
                      id: "satellite_only",
                      label: "Só PC",
                      active: satelliteConfig().mode === "satellite_only",
                      onPress: () => updateSatelliteConfig({ mode: "satellite_only" }),
                    },
                  ]}
                />

                <TextField
                  compact={true}
                  label="Endereço do PC"
                  value={satHostDraft()}
                  placeholder="http://192.168.1.50:11434"
                  onChange={(v) => satHostDraft.set(v)}
                />
                <TextField
                  compact={true}
                  label="Chave opcional"
                  masked={true}
                  value={satTokenDraft()}
                  placeholder="Opcional"
                  onChange={(v) => satTokenDraft.set(v)}
                />

                <View class="flex-row gap-2">
                  <View class="flex-1">
                    <ActionButton compact={true} fullWidth={true} kind="quiet" label="Salvar" onPress={handleSaveSatellite} />
                  </View>
                  <View class="flex-1">
                    <ActionButton
                      compact={true}
                      fullWidth={true}
                      kind="quiet"
                      label="Testar"
                      onPress={() => {
                        const host = satelliteConfig().endpointUrl || satHostDraft().trim();
                        if (!host) {
                          satNotice.set("Informe o endereço primeiro.");
                          return;
                        }
                        dispatchLanSatelliteCommand({ action: "ping", reqId: `ping-${Date.now()}`, url: host });
                      }}
                    />
                  </View>
                </View>

                <If when={Boolean(satNotice() || satellitePingStatus())}>
                  <Text class="text-xs" style={{ color: duo()?.muted ?? "#bab2d2" }}>
                    {satNotice() || satellitePingStatus()}
                  </Text>
                </If>

                <If when={discoveredSatelliteHosts().length > 0}>
                  <View style={{ gap: 6 }}>
                    <Each of={discoveredSatelliteHosts()} key={(h) => h.url}>
                      {(item) => (
                        <ActionButton
                          compact={true}
                          fullWidth={true}
                          kind="quiet"
                          label={`${item().serviceName} · ${item().url}`}
                          onPress={() => {
                            satHostDraft.set(item().url);
                            updateSatelliteConfig({ endpointUrl: item().url });
                          }}
                        />
                      )}
                    </Each>
                  </View>
                </If>
              </View>
            </ConnectedCard>

            <ConnectedCard position="bottom">
              <View style={{ gap: 12 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  Atalhos de casa (rede local)
                </Text>
                <TextField
                  compact={true}
                  label="Nome"
                  value={webhookLabel()}
                  placeholder="Ex.: Luz da sala"
                  onChange={(v) => webhookLabel.set(v)}
                />
                <TextField
                  compact={true}
                  label="Frase falada"
                  value={webhookTriggers()}
                  placeholder="acender luz da sala"
                  onChange={(v) => webhookTriggers.set(v)}
                />
                <TextField
                  compact={true}
                  label="Endereço local"
                  value={webhookUrl()}
                  placeholder="http://192.168.1.10:8123/api/webhook/luz"
                  onChange={(v) => webhookUrl.set(v)}
                />
                <ActionButton compact={true} fullWidth={true} kind="quiet" label="Salvar atalho" onPress={handleSaveWebhook} />
                <If when={Boolean(webhookNotice())}>
                  <Text class="text-xs" style={{ color: duo()?.muted ?? "#bab2d2" }}>
                    {webhookNotice()}
                  </Text>
                </If>

                <If when={localWebhookRules().length > 0}>
                  <View style={{ gap: 6 }}>
                    <Each of={localWebhookRules()} key={(r) => r.id}>
                      {(rule) => (
                        <View class="flex-row items-center justify-between gap-2">
                          <Text class="text-xs flex-1" style={{ color: duo()?.text ?? "#f6f3ff", numberOfLines: 1 }}>
                            {rule().name}
                          </Text>
                          <ActionButton
                            compact={true}
                            kind="danger"
                            label="Remover"
                            onPress={() => removeLocalWebhook(rule().id)}
                          />
                        </View>
                      )}
                    </Each>
                  </View>
                </If>
              </View>
            </ConnectedCard>
          </SettingsReveal>
        </If>
      </View>
    </View>
  );
}
