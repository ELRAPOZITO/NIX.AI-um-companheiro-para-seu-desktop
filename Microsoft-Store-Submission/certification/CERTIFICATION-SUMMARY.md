# Relatório Oficial de Certificação Local & Testes E2E — Nix Amber BETA (`NIXLABS.NixAmberBETA`)

- **Identidade oficial validada:**
  - **Name:** `NIXLABS.NixAmberBETA`
  - **Publisher:** `CN=132C3E66-A4A2-45E7-BEA8-200D4B1A2EE1`
  - **PublisherDisplayName:** `NIX LABS`
  - **DisplayName:** `Nix Amber BETA`
  - **Version:** `1.0.0.0` (`x64`)
  - **Package Family Name verificado pelo Windows:** **`NIXLABS.NixAmberBETA_cetxg9466d9ej`** (correspondência exata!)
- **Máquina de teste:** NASA — AMD Ryzen 5 5500 (6C/12T), 32 GB RAM, AMD Radeon RX 5700 XT (8 GB VRAM Vulkan), Windows 11 Pro 26H2 (Build 26300.0)
- **Data:** 2026-12-14
- **Ferramenta oficial:** Windows App Certification Kit (WACK) `10.0.26100.7705`

---

## 1. Resultado Oficial do Windows App Certification Kit (WACK)

**`OVERALL_RESULT: PASS`** (`23 PASS` | `0 WARNING` | `0 MANDATORY_FAIL` | `1 Optional FAIL` esperado em Desktop Bridge `runFullTrust`)

- **13/13 testes obrigatórios (`Optional=FALSE`) aprovados:** Manifesto do aplicativo, Recursos Empresariais, Pacotes de Recursos, Analisador de arquivos banidos, Assinatura de código privado, Identidade visual, Recursos de uso especial, Metadados WinRT (6/6) e **DPI alto (`PerMonitorV2`)**.
- **Testes opcionais (`Optional=TRUE`):** Assinatura digital (**PASS**), UAC (**PASS**), **Conta do aplicativo** (**PASS**), Associações de arquivo (**PASS**), Verificações de Registro (**PASS**), Recursos do aplicativo `resources.pri` (**PASS**), Configuração de depuração (**PASS**), Uso de arquivo morto (**PASS**), Arquivos adequados da plataforma (**PASS**).
- **Único item opcional não aprovado (`Optional=TRUE`):** REQ 25 — *Executáveis bloqueados* (verificação estática do Windows S Mode para `CreateProcessW`/`ShellExecuteW`/PowerShell/WSL presentes em `.NET 10`, `Electron` e `llama.cpp`; comportamento padrão de aplicativos `runFullTrust` na Microsoft Store, justificado em *Notes for Certification*).

Relatório XML oficial completo: `certification/WACK-Report-NixAmberBETA-1.0.0.0.xml`.

---

## 2. Testes Reais Executados sob `NIXLABS.NixAmberBETA_cetxg9466d9ej` (Zero Simulação)

| Verificação | Resultado | Evidência Real |
|---|---|---|
| Testes automatizados C# (`Checks`) | **24 / 24 PASS** | Inclui verificação #24 do `StoreRuntime` MSIX vs Standalone |
| Testes Organic Face (`Face/test-face.mjs`) | **4 / 4 PASS** | Geometria, paletas, animações e canvas |
| Testes Electron (`npm test`) | **10 / 10 PASS** | 4 V2 expressions + 4 Micro-IA (14 reações) + 2 CloudService |
| Instalação real MSIX `1.0.0.0` (`Add-AppxPackage`) | **PASS** | `C:\Program Files\WindowsApps\NIXLABS.NixAmberBETA_1.0.0.0_x64__cetxg9466d9ej` |
| Validação exata do Package Family Name | **PASS** | `NIXLABS.NixAmberBETA_cetxg9466d9ej` |
| Registro no Menu Iniciar | **PASS** | `Nix Amber BETA (NIXLABS.NixAmberBETA_cetxg9466d9ej!NixAmber)` |
| `StoreRuntime` dentro do MSIX | **PASS** | `channel=microsoft-store`, `isPackagedMsix=True`, `allowRuntimeExecutableDownload=False`, `updatesManagedByStore=True` |
| Runtimes embutidos (CPU + Vulkan) | **PASS** | `runtimes\llama-vulkan\llama-server.exe` e `runtimes\llama-cpu\llama-server.exe` |
| Inferência local real em GPU Vulkan (RX 5700 XT) | **PASS** | `Qwen3-0.6B-Q4_0.gguf` respondeu em **3.096 ms (3,10 s)** via runtime Vulkan embutido |
| Abertura real `Nix Amber BETA` + `NIX Code` no MSIX | **PASS** | `Nix Amber BETA` (PID 33420) e `NIX Code` (PID 19400) iniciados sob a identidade oficial |
| PowerShell e WSL dentro do contexto MSIX | **PASS** | PowerShell `5.1.26100.10248` e distro WSL `NIX-Build` acessíveis |
| Atualização real `1.0.0.0 → 1.0.1.0` + Preservação de dados | **PASS** | Marcador JSON e modelo GGUF (`428.970.080` bytes) preservados em `Packages\NIXLABS.NixAmberBETA_cetxg9466d9ej\LocalCache\Local` |
| Desinstalação limpa (`Remove-AppxPackage`) | **PASS** | `packageInstalled=False`, `profileRemaining=False` |
| Preservação Standalone EXE / Portátil / Android | **PASS** | Zero alterações em `apps/nsh`, `build.ps1` e `NixCode.iss`; artefatos preservados |
