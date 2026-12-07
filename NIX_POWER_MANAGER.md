# NIX_POWER_MANAGER.md — Engenharia Energética da Bateria Adaptada (10.000 mAh / BMS 5.000 mAh)

> **Hardware:** Célula física nominal de ~10.000 mAh + BMS original Samsung (5.000 mAh, `max77705-fuelgauge`) + módulo externo TP4056 USB-C com switch físico.  
> **Princípio de segurança:** Monitoramento e estimativa 100% somente leitura por software. Nunca altera limites de carga, nunca desativa proteções, nunca força descargas profundas.

---

## 1. Leituras Reais Coletadas no SM-S918B (`dumpsys battery` & `thermalservice`)

| Métrica | Leitura Real (11:05–11:06) | Leitura Anterior (09:50) | Interpretação Técnica |
| --- | --- | --- | --- |
| Porcentagem Android (`level`) | `33%` | `37%` | Calculada pela BMS de 5.000 mAh (`1576 / 0.33 ≈ 4776 mAh`) |
| `charge counter` | `1.576.350 µAh` (`1.576 mAh`) | `1.767.000 µAh` | Contador coulomb da BMS original (escala de 5 Ah) |
| Tensão (`voltage`) | `3.990 mV` sob `-953 mA` (`4.057 mV` broadcast) | `4.123 mV` sob `-310 mA` | **4,12 V OCV indica ~90% de carga real em Li-ion 4,20 V!** |
| Corrente (`current now` / `avg`) | `-953 mA` / `-707 mA` | `-310 mA` | Potência em uso moderado: `~2,87 W` a `3,80 W` |
| Temperatura (`temperature`) | **`-200` (`-20,0 °C`)** | **`-200` (`-20,0 °C`)** | **FALHA DE TERMISTOR NTC (circuito aberto)** |
| `battery IcAuthenticationResults` | `[false]` | `[false]` | Autenticação do chip original falhou/inativa |
| `batteryCurrentEvent` | `0x40040000` | `0x40040000` | Flag de proteção térmica de baixa temperatura ativa |
| `/sys/class/power_supply/battery/*` | `Permission denied` para `shell` | — | Acesso oficial e seguro via Android `BatteryManager` API |

---

## 2. Por que o Android Fica ~36 Horas em 1% (Explicação Comprovada)

1. A BMS original (`max77705-fuelgauge`) possui um modelo de capacidade máxima de ~4.776–5.000 mAh (`ASOC=90`, `BSOH=97`).
2. Como o carregamento externo ocorre pelo módulo TP4056 via switch físico (sem passar pelo controlador de carga interno do aparelho), e a célula tem o **dobro da capacidade física (10.000 mAh)**, o contador coulomb da BMS atinge `1%` depois de drenar ~4.800 mAh — quando a célula de 10.000 mAh ainda possui ~5.000 mAh reais armazenados (~3,80 V a 3,85 V)!
3. Ao mesmo tempo, o **termistor desconectado (`-20,0 °C`)** ativa o **cold-throttling** no kernel Samsung, derrubando a CPU em ~35% e a GPU Adreno 740 em 52% (`348 MHz` em vez de `719 MHz`).

---

## 3. Modelo de Estimativa Independente Implementado (`apps/nsh/nix-power-manager.ts`)

O módulo `NixPowerManager` (com telemetria nativa em `NixHardwareTelemetry.java`) calcula uma estimativa independente transparente:

1. **Compensação de queda interna de tensão (IR drop):**
   $$V_{\text{OCV}} \approx V_{\text{medido}} + |I_{\text{descarga}}| \cdot R_{\text{int}}$$
   com **$R_{\text{int}} \approx 0{,}185\;\Omega$ medido diretamente no hardware real** durante o primeiro teste de inferência CPU no SM-S918B (`4,047 V @ -0,571 A` → `3,692 V @ -2,488 A`: $\Delta V / \Delta I = 0{,}355 / 1{,}917 \approx 0{,}185\;\Omega$, refletindo célula + trilhas + switch + BMS).
   > **Observação física importante:** com $R_{\text{int}} \approx 0{,}185\;\Omega$, uma carga de `3 A` causa queda instantânea de ~`0,55 V` nos terminais. Manter fiação curta/grossa e switch de baixa resistência de contato reduz quedas de tensão em picos de IA.
2. **Curva OCV → SoC calibrada para Li-ion `4,20 V` (confirmada pelo Maicon em 2026-12-07)** (`3,30 V = 0%`, `3,84 V = 50%`, `4,03 V = 80%`, `4,11 V = 90%`, `4,20 V = 100%`).
3. **Fusão OCV + Delta Coulomb** (`85%` integração de corrente sobre capacidade nominal de `10.000 mAh` + `15%` correção lenta pela curva OCV).
4. **Aplicação nos dados reais de hoje (`11:05`):**
   - Android relata: **`33%`**
   - Tensão medida: `4.057 mV` sob `-707 mA` → $V_{\text{OCV}} \approx 4.114\;\text{mV}$
   - Estimativa independente do NIX: **`~90% (±12%)`** (margem inclui `+3%` enquanto a tensão máxima de 4,20 V não for confirmada fisicamente).
   - Consumo médio: **`~2,87 W`** · Autonomia estimada nessa carga: **`~12,7 h`**.
5. **Medição de delta energético da IA:** compara a linha de base em repouso com o consumo instantâneo durante inferência ativa (`inferenceDeltaWatts`).

---

## 4. Checklist de Segurança Física Antes de Benchmarks Intensivos

Antes de liberar testes sustentados de inferência (CPU/GPU/NPU):

- [x] Confirmada a **tensão máxima real** da célula de 10.000 mAh: **`4,20 V`** (compatível com o corte de `4,20 V` do TP4056; calibrado em `nix-power-manager.ts`).
- [x] Medida a resistência interna real do conjunto (célula + BMS + switch + fiação): **$R_{\text{int}} \approx 0{,}185\;\Omega$** (`4,047 V @ -0,571 A` → `3,692 V @ -2,488 A`).
- [x] **Investigação forense do sensor NTC (`-20,0 °C`) concluída via `SDHMS/SIOP`:**
  - Placa-mãe saudável: `AP=40,1 °C`, `CHG=38,0 °C`, `DC=37,5 °C`, `PA=36,9 °C`, `SKIN=23,2 °C`, `voltage=4,041 V`, `current=-641 mA`.
  - `USB`, `DNSPK` e `CP` em `-20,0 °C` decorrem da placa SUB defeituosa.
  - `BAT` (`MAINBATRAW = -20,0 °C`) ocorre no `SM-S918B` quando o **flex da bobina de carregamento sem fio / NFC** (onde fica o termistor NTC de temperatura da bateria) está desconectado, ausente ou com trilha rompida.
- [x] **Resolvido fisicamente em 2026-12-07 11:59:** Maicon reinstalou a bobina original NFC/indução. O sensor `BAT` / `MAINBATRAW` saiu de `-20,0 °C` para **`+26,0 °C` em repouso** (`+28,5 °C` sob carga sustentada de IA), restaurando integralmente a proteção térmica nativa da célula e eliminando o cold-throttling (`Cortex-X3` `2,22→2,84 GHz`, `Adreno 740` `348→719 MHz`). Apenas `USB` permanece em `-20,0 °C` devido à placa SUB defeituosa.
