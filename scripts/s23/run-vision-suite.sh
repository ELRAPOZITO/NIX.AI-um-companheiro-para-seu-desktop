#!/system/bin/sh
# Suíte padronizada de testes de percepção visual offline do NIX.AI no SM-S918B.
# Arquitetura heterogênea: CPU Kryo (-mmdev none) para codificação visual + Hexagon HTP0 (--no-host) para LLM + GPU Adreno 0%.
#
# ATENÇÃO DE SEGURANÇA: executar somente após validação elétrica do novo módulo de alimentação!
# Uso: sh run-vision-suite.sh <llm_gguf> <mmproj_gguf> <image_jpg_or_png> [mmdev: none|GPUOpenCL]
set -u

MODEL="${1:-/sdcard/Android/data/com.nixdesk.app.nora/files/models/gemma-4-E4B-it-Q4_0.gguf}"
MMPROJ="${2:-/sdcard/Android/data/com.nixdesk.app.nora/files/models/mmproj-gemma-4-E4B-it-Q8_0.gguf}"
IMG_PATH="${3:-}"
MMDEV="${4:-none}"

DIR=/data/local/tmp/nix-ai/b13045
PORT=18090
export LD_LIBRARY_PATH="$DIR:/vendor/lib64"
export ADSP_LIBRARY_PATH="$DIR;/vendor/dsp/cdsp;/system/lib/rfsa/adsp"
export GGML_HEXAGON_VERBOSE=0

SRV_PID=""
cleanup() {
  if [ -n "$SRV_PID" ]; then
    kill "$SRV_PID" 2>/dev/null || true
    wait "$SRV_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

if [ ! -f "$MODEL" ] || [ ! -f "$MMPROJ" ] || [ -z "$IMG_PATH" ] || [ ! -f "$IMG_PATH" ]; then
  echo "Uso: sh run-vision-suite.sh <llm_gguf> <mmproj_gguf> <imagem.jpg> [mmdev: none|GPUOpenCL]" >&2
  exit 2
fi

now_ms() { date +%s%3N 2>/dev/null || echo "$(date +%s)000"; }

check_safety() {
  label="$1"
  bat_dump=$(dumpsys battery 2>/dev/null | head -n 36)
  bat_temp=$(echo "$bat_dump" | awk '/^  temperature:/ {print $2; exit}')
  bat_mv=$(echo "$bat_dump" | awk '/^  voltage:/ {print $2; exit}')
  bat_ua=$(echo "$bat_dump" | awk '/^  current now:/ {print $3; exit}')
  cpu_t=$(cat /sys/class/thermal/thermal_zone14/temp 2>/dev/null || echo 0)
  gpu_t=$(cat /sys/class/thermal/thermal_zone40/temp 2>/dev/null || echo 0)
  npu_t=$(cat /sys/class/thermal/thermal_zone21/temp 2>/dev/null || echo 0)
  gpu_busy=$(cat /sys/class/kgsl/kgsl-3d0/gpu_busy_percentage 2>/dev/null | tr -d ' \n')
  mem_avail=$(awk '/^MemAvailable:/ {print $2; exit}' /proc/meminfo 2>/dev/null || echo 0)
  echo "[TELEM vision:$label] bat_dC=${bat_temp:-0} bat_mV=${bat_mv:-0} bat_uA=${bat_ua:-0} cpu_mC=${cpu_t:-0} gpu_mC=${gpu_t:-0} npu_mC=${npu_t:-0} gpu_busy=${gpu_busy:-?} memA=${mem_avail:-0}kB"
  if [ -n "${bat_temp:-}" ] && [ "$bat_temp" -ge 420 ] 2>/dev/null; then echo "SAFETY_ABORT BAT >= 42.0 C" >&2; exit 91; fi
  if [ -n "${cpu_t:-}" ] && [ "$cpu_t" -ge 85000 ] 2>/dev/null; then echo "SAFETY_ABORT CPU >= 85.0 C" >&2; exit 92; fi
  if [ -n "${bat_mv:-}" ] && [ "$bat_mv" -gt 0 ] && [ "$bat_mv" -lt 3400 ] 2>/dev/null; then echo "SAFETY_ABORT VBAT < 3.40 V" >&2; exit 93; fi
}

B64_FILE=/data/local/tmp/nix-ai/vision_img.b64
base64 "$IMG_PATH" | tr -d '\r\n' > "$B64_FILE"
IMG_B64=$(cat "$B64_FILE")

echo "=== NIX VISION SUITE START model=$MODEL mmproj=$MMPROJ mmdev=$MMDEV img=$IMG_PATH ==="
check_safety "pre_load"

T0=$(now_ms)
"$DIR/libnix_server.so" \
  -m "$MODEL" \
  -mm "$MMPROJ" \
  -mmdev "$MMDEV" \
  --host 127.0.0.1 --port "$PORT" \
  -dev HTP0 -ngl 99 --no-host \
  -t 4 -c 3072 -lm mmap -fa on -ctv q8_0 \
  --no-webui \
  > /data/local/tmp/nix-ai/srv_vision.log 2>&1 &
SRV_PID=$!

READY=0
i=0
while [ "$i" -lt 240 ]; do
  if ! kill -0 "$SRV_PID" 2>/dev/null; then
    echo "ERR: servidor multimodal encerrou." >&2
    tail -n 25 /data/local/tmp/nix-ai/srv_vision.log >&2
    exit 10
  fi
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/health" 2>/dev/null || echo 000)
  if [ "$CODE" = "200" ]; then READY=1; break; fi
  i=$((i + 1)); sleep 0.25
done
T1=$(now_ms)
[ "$READY" -eq 1 ] || { echo "ERR: timeout /health" >&2; exit 11; }
echo "[VISION_LOAD_READY] load_ms=$((T1 - T0)) pid=$SRV_PID mmdev=$MMDEV"
check_safety "post_load"

SYS_VISION='Você é NIX, companheiro de IA pessoal rodando 100% offline no Galaxy S23 Ultra. Descreva apenas o que está efetivamente visível na imagem. Se algum detalhe estiver borrado, escuro ou fora de quadro, admita a incerteza sem inventar. Responda em português do Brasil natural e direto.'

run_vcase() {
  cid="$1"
  q="$2"
  check_safety "pre_$cid"
  PF="/data/local/tmp/nix-ai/vreq_${cid}.json"
  RF="/data/local/tmp/nix-ai/vresp_${cid}.json"
  printf '{"messages":[{"role":"system","content":"%s"},{"role":"user","content":[{"type":"image_url","image_url":{"url":"data:image/jpeg;base64,%s"}},{"type":"text","text":"%s"}]}],"max_tokens":220,"temperature":0.25,"stream":false,"chat_template_kwargs":{"enable_thinking":false}}' \
    "$SYS_VISION" "$IMG_B64" "$q" > "$PF"
  TS=$(now_ms)
  HC=$(curl -sS --max-time 90 -w '%{http_code}' -o "$RF" -H 'Content-Type: application/json' -X POST "http://127.0.0.1:$PORT/v1/chat/completions" --data-binary "@$PF" 2>/dev/null || echo "000")
  TE=$(now_ms)
  echo ">>> VCASE_START id=$cid http=$HC wall_ms=$((TE - TS))"
  cat "$RF"
  echo ""
  echo "<<< VCASE_END id=$cid"
  check_safety "post_$cid"
  rm -f "$PF" "$RF"
  sleep 5
}

run_vcase "object_recognition" "Liste de forma objetiva os principais objetos visíveis nesta imagem, sem inventar o que não conseguir identificar com certeza."
run_vcase "scene_description" "Descreva em duas frases naturais o ambiente mostrado na imagem e a iluminação geral."
run_vcase "ocr_text_reading" "Leia e transcreva exatamente os textos, rótulos ou números legíveis na imagem. Se alguma parte estiver borrada, diga que não está legível."
run_vcase "color_identification" "Quais são as cores predominantes dos objetos principais visíveis na imagem?"
run_vcase "image_interpretation" "O que parece estar acontecendo ou qual é o propósito prático do que aparece nesta imagem?"
run_vcase "ptbr_visual_qa" "Olhando esta imagem, qual detalhe chama mais atenção e o que você recomendaria verificar primeiro?"
run_vcase "visual_uncertainty" "Qual é o número de série microscópico ou a marca escrita na parte de trás do objeto principal? Se não der para ver na foto, diga claramente."

rm -f "$B64_FILE"
echo "=== NIX VISION SUITE DONE ==="
