#!/system/bin/sh
# Benchmark reproduzivel CPU vs Adreno 740 OpenCL vs Qualcomm Hexagon HTP v73 (NPU) no SM-S918B.
# Uso: sh run-bench.sh <mode: list|cpu|opencl|npu|chat> [model_path] [prompt_n] [gen_n] [reps]
set -u

MODE="${1:-list}"
MODEL="${2:-/data/local/tmp/nix-ai/models/Qwen3-0.6B-Q8_0.gguf}"
PROMPT_N="${3:-128}"
GEN_N="${4:-64}"
REPS="${5:-2}"

DIR=/data/local/tmp/nix-ai/b13045
export LD_LIBRARY_PATH="$DIR:/vendor/lib64"
export ADSP_LIBRARY_PATH="$DIR;/vendor/dsp/cdsp;/system/lib/rfsa/adsp"
export GGML_HEXAGON_VERBOSE=1

snap() {
  label="$1"
  cpu_t=$(cat /sys/class/thermal/thermal_zone14/temp 2>/dev/null)
  gpu_t=$(cat /sys/class/thermal/thermal_zone40/temp 2>/dev/null)
  npu_t=$(cat /sys/class/thermal/thermal_zone21/temp 2>/dev/null)
  gpu_clk=$(cat /sys/class/kgsl/kgsl-3d0/clock_mhz 2>/dev/null)
  gpu_max=$(cat /sys/class/kgsl/kgsl-3d0/max_clock_mhz 2>/dev/null)
  gpu_busy=$(cat /sys/class/kgsl/kgsl-3d0/gpu_busy_percentage 2>/dev/null)
  batt=$(dumpsys battery 2>/dev/null | head -n 32 | grep -E '^  (voltage|current now|level):' | tr '\n' ' ')
  echo "[TELEM $label] cpu=${cpu_t}mC gpu=${gpu_t}mC npu=${npu_t}mC gpu_clk=${gpu_clk}/${gpu_max}MHz gpu_busy=${gpu_busy} | $batt"
}

case "$MODE" in
  list)
    "$DIR/llama-bench" --list-devices 2>&1
    ;;
  cpu)
    snap pre-cpu
    "$DIR/llama-bench" -m "$MODEL" -dev none -ngl 0 -t 4 -p "$PROMPT_N" -n "$GEN_N" -r "$REPS" 2>&1
    snap post-cpu
    ;;
  opencl)
    snap pre-opencl
    "$DIR/llama-bench" -m "$MODEL" -dev GPUOpenCL -ngl 99 -t 4 -p "$PROMPT_N" -n "$GEN_N" -r "$REPS" 2>&1
    snap post-opencl
    ;;
  npu)
    snap pre-npu
    "$DIR/llama-bench" -m "$MODEL" -dev HTP0 -ngl 99 -t 4 -p "$PROMPT_N" -n "$GEN_N" -r "$REPS" 2>&1
    snap post-npu
    ;;
  chat)
    DEV="${3:-none}"
    NGL="${4:-0}"
    snap pre-chat
    "$DIR/llama-completion" -m "$MODEL" -dev "$DEV" -ngl "$NGL" -t 4 -c 2048 -n 128 --temp 0.2 --no-conversation --no-warmup \
      -p '<|im_start|>system
Você é o NIX, companheiro de IA pessoal local do Maicon rodando totalmente offline no Samsung Galaxy S23 Ultra. Responda em português do Brasil, de forma natural, clara e concisa. Só use JSON de ferramenta quando o usuário pedir explicitamente uma ação no aparelho.
<|im_end|>
<|im_start|>user
NIX, me cumprimente rapidamente e me diga em duas frases por que rodar localmente no S23 Ultra com NPU Hexagon é melhor que depender da nuvem.
<|im_end|>
<|im_start|>assistant
' 2>&1
    snap post-chat
    ;;
  tooltest)
    DEV="${3:-HTP0}"
    NGL="${4:-99}"
    snap pre-tool
    "$DIR/llama-completion" -m "$MODEL" -dev "$DEV" -ngl "$NGL" -t 4 -c 2048 -n 96 --temp 0.0 --no-conversation --no-warmup \
      -p '<|im_start|>system
Você é o NIX. Ferramentas disponíveis:
1. get_battery_status() - consulta tensão, corrente e autonomia estimada.
2. set_reminder(title: string, minutes: number) - cria um lembrete local.
Quando o usuário pedir uma ação coberta por uma ferramenta, responda APENAS com JSON válido no formato {"tool": "nome", "args": {...}}.
<|im_end|>
<|im_start|>user
NIX, cria um lembrete para eu verificar a temperatura da bateria em 20 minutos.
<|im_end|>
<|im_start|>assistant
' 2>&1
    snap post-tool
    ;;
esac
