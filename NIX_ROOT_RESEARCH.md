# NIX_ROOT_RESEARCH.md — Investigação de Root sem USB (`SM-S918B`)

> **Dispositivo analisado:** Samsung Galaxy S23 Ultra (`SM-S918B`, `dm3q`, CSC `ZTO`/`OWO`)  
> **Firmware exato:** `S918BXXUAGZIF` · **Android 17 (API 37)** · **One UI 9.0** · **Patch:** `2026-10-05`  
> **Kernel:** `5.15.197-android13-8-34343818-abS918BXXUAGZIF` (2026-09-27)  
> **Bootloader:** Bloqueado (`flash.locked=1`, `verifiedbootstate=green`, Knox `warranty_bit=0`, non-A/B)  
> **Restrição crítica:** Placa SUB com defeito — **sem comunicação USB / sem Download Mode Odin para recuperação**.

---

## 1. Diagnóstico do Estado Atual de Bootloader e OEM Unlock

- `ro.boot.flash.locked=1` e `ro.boot.vbmeta.device_state=locked`.
- `ro.boot.warranty_bit=0` (Knox `0x0` intacto; `vaultkeeper` em execução).
- `settings get global oem_unlock_enabled` retorna `null` (`ro.oem_unlock_supported` vazio).
- A partir da **One UI 8 / One UI 9**, a Samsung passou a remover/bloquear o desbloqueio OEM em builds recentes de diversos modelos `SM-S918B` (inclusive com verificação em nível de bootloader/fuses). Além disso, o bootloader está no binário **`U A` (SWREV 10)**, impedindo downgrade para firmwares de binário inferior.

---

## 2. Análise Comparativa de Métodos de Root

| Método | Funciona sem USB? | Compatível com `S918BXXUAGZIF`? | Risco sem USB | Conclusão |
| --- | --- | --- | --- | --- |
| **Magisk** | **Não** (exige bootloader desbloqueado + Odin via USB para flashear `init_boot.img` / `AP`) | Não sem desbloqueio OEM + USB | Crítico (wipe + bootloop irrecuperável sem USB) | **Inviável atualmente** |
| **KernelSU (persistente)** | **Não** (exige flash de kernel/boot via Odin/fastboot) | Não sem desbloqueio OEM + USB | Crítico | **Inviável atualmente** |
| **APatch** | **Não** (exige patch e flash da imagem `boot`/`init_boot` com bootloader desbloqueado) | Não sem desbloqueio OEM + USB | Crítico | **Inviável atualmente** |
| **Root temporário via `Root My Galaxy` (KernelSU Next + BOPE)** | **Sim** (em firmwares suportados, via app local sem USB e sem disparar Knox `0x0`) | **NÃO para `S918BXXUAGZIF` no estado atual (v0.6.0)** — ver Seção 3 | Moderado a alto se usado com offsets incompatíveis ou módulos persistentes | **Não executar** na build atual |
| **Shizuku (via Depuração sem fio ADB)** | **Sim — 100% sem USB** | **Sim (já instalado: `moe.shizuku.privileged.api`)** | Muito baixo (reversível no reboot) | **Alternativa recomendada** |
| **Recursos administrativos via ADB Wi-Fi** | **Sim — 100% sem USB** | **Sim (validado agora)** | Baixo | **Em uso ativo** |

---

## 3. Verificação de Autenticidade: Projeto "Root My Galaxy — SM-S918B"

Investigação realizada diretamente na API e código público do repositório oficial no GitHub (`soumarcelino/Root-My-Galaxy-SM-S918B`):

- **Autenticidade:** **Projeto comunitário real e open-source** (licença **Apache 2.0**, criado em 2026-08-13, 83 estrelas, 12 forks, última atualização de código em 2026-10-01, release `v0.6.0`). Não confundir com sites de anúncios genéricos com o mesmo nome.
- **Mecanismo técnico:** Utiliza o motor open-source **BOPE (Brazilian Open Payload Engine)** para executar escalação temporária de privilégios no kernel Linux `5.15` do `SM-S918B` e carregar o **KernelSU Next v3.4.0** sem desbloquear o bootloader e mantendo Knox `0x0`. O root é **temporário** (não persiste após reinicialização).
- **Alvos oficialmente suportados na `v0.6.0` (`targets-v3.json` / README):**
  - `S918BXXUAZZI8` (One UI 9 Beta 2)
  - `S918BXXUAZZHL` (One UI 9 Beta)
  - `S918BXXSAFZH3`, `S918BXXSAFZG1`, `S918BXXSAFZF5` (One UI 8.5)
- **Compatibilidade com o nosso S23 Ultra (`S918BXXUAGZIF`):**
  - **INCOMPATÍVEL na versão `v0.6.0`.** Nossa firmware `S918BXXUAGZIF` (One UI 9 estável, patch `2026-10-05`, kernel de 27/09/2026) é posterior às betas `ZZHL`/`ZZI8`.
  - O próprio projeto alerta explicitamente: *"Each target is tied to an exact model, firmware, and kernel... matching only the phone model is not enough."*
  - **Risco sem porta USB:** Embora o BOPE tenha verificações de preflight para recusar firmwares desconhecidas, tentar forçar exploits de kernel ou instalar módulos KernelSU sem uma porta USB funcional (Odin) para recuperação em caso de bootloop representa risco inaceitável.

---

## 4. Por que o Root NÃO é Necessário para o Motor de IA do NIX

Nossa sonda nativa real (`nix_hw_probe`) **provou no hardware SM-S918B sem root** que todos os aceleradores de IA estão acessíveis:

1. **CPU ARM64 (`i8mm`, `dotprod`, `fp16`, `bf16`):** acesso integral sem root.
2. **GPU Adreno 740 — OpenCL 3.0 (`libOpenCL.so`):** público em `/vendor/etc/public.libraries.txt`; kernel computacional validado sem root.
3. **GPU Adreno 740 — Vulkan 1.3.128:** `11.044 MB` heap unificada e filas de compute validadas sem root.
4. **NPU Qualcomm Hexagon (`HTP v73`):** `libcdsprpc.so` público + `/dev/adsprpc-smd` (`O_RDONLY` OK) + `rpcmem_alloc` (DMA/ION) validados sem root.
5. **Telemetria de bateria, temperatura (CPU/GPU/NPU/DDR), clocks e throttling:** 100% legíveis sem root via `BatteryManager`, `PowerManager`, `/sys/class/thermal/` e `/sys/class/kgsl/`.
6. **Shizuku + ADB Wi-Fi:** já instalados e capazes de cobrir automações privilegiadas (`uid=2000`) sem risco de brick.

## 5. Recomendação Final

- **Não tentar root** nem atualizar/alterar firmware enquanto a placa SUB (USB) não for reparada e sem autorização expressa do Maicon.
- **Usar Shizuku + ADB Wi-Fi** quando o NIX precisar de permissões administrativas de shell (`pm`, `dumpsys`, automações seguras).
- **Manter o aparelho na `S918BXXUAGZIF`** sem atualizações OTA automáticas (que podem fechar ainda mais recursos ou alterar o comportamento do sistema durante o desenvolvimento).
