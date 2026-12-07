#!/system/bin/sh
# Suíte padronizada de comparação de inteligência real no SM-S918B (Galaxy S23 Ultra).
# Executa UM modelo por vez no mesmo motor residente (libnix_server.so b13045) usado pelo APK do NIX.AI,
# respeitando limites térmicos/elétricos e coletando TTFT, tok/s, tempo de carga, RAM, temperatura e potência.
#
# Uso: sh run-intelligence-suite.sh <model_path> <dev: HTP0|none> <ngl: 99|0> <ctx> <max_tokens> <tag> [enable_thinking: 0|1]
set -u

MODEL="${1:-}"
DEV="${2:-HTP0}"
NGL="${3:-99}"
CTX="${4:-2048}"
MAX_TOK="${5:-256}"
TAG="${6:-run}"
THINK="${7:-0}"

DIR=/data/local/tmp/nix-ai/b13045
PORT=18089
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

if [ -z "$MODEL" ] || [ ! -f "$MODEL" ]; then
  echo "ERR: modelo nao encontrado: $MODEL" >&2
  exit 2
fi

now_ms() {
  # date +%s%3N funciona no toybox do Android 17
  date +%s%3N 2>/dev/null || echo "$(date +%s)000"
}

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
  rss_kb=0
  if [ -n "$SRV_PID" ] && [ -r "/proc/$SRV_PID/status" ]; then
    rss_kb=$(awk '/^VmRSS:/ {print $2; exit}' "/proc/$SRV_PID/status" 2>/dev/null || echo 0)
  fi
  echo "[TELEM $TAG:$label] bat_dC=${bat_temp:-0} bat_mV=${bat_mv:-0} bat_uA=${bat_ua:-0} cpu_mC=${cpu_t:-0} gpu_mC=${gpu_t:-0} npu_mC=${npu_t:-0} gpu_busy=${gpu_busy:-?} mem_avail_kB=${mem_avail:-0} srv_rss_kB=${rss_kb:-0}"

  if [ -n "${bat_temp:-}" ] && [ "$bat_temp" -ge 420 ] 2>/dev/null; then
    echo "SAFETY_ABORT: bateria >= 42.0 C ($bat_temp dC)" >&2
    exit 91
  fi
  if [ -n "${cpu_t:-}" ] && [ "$cpu_t" -ge 85000 ] 2>/dev/null; then
    echo "SAFETY_ABORT: CPU >= 85.0 C ($cpu_t mC)" >&2
    exit 92
  fi
  if [ -n "${bat_mv:-}" ] && [ "$bat_mv" -gt 0 ] && [ "$bat_mv" -lt 3400 ] 2>/dev/null; then
    echo "SAFETY_ABORT: tensao bateria < 3.40 V ($bat_mv mV)" >&2
    exit 93
  fi
}

echo "=== SUITE START tag=$TAG model=$MODEL dev=$DEV ngl=$NGL ctx=$CTX max_tok=$MAX_TOK think=$THINK ==="
check_safety "pre_load"

EXTRA_ARGS=""
MODEL_BYTES=$(wc -c < "$MODEL" 2>/dev/null || echo 0)
if [ "$DEV" = "HTP0" ] && [ "$MODEL_BYTES" -gt 2500000000 ] 2>/dev/null; then
  EXTRA_ARGS="--no-host"
fi

T0=$(now_ms)
"$DIR/libnix_server.so" \
  -m "$MODEL" \
  --host 127.0.0.1 \
  --port "$PORT" \
  -dev "$DEV" \
  -ngl "$NGL" \
  -t 4 \
  -c "$CTX" \
  $EXTRA_ARGS \
  --no-webui \
  > "/data/local/tmp/nix-ai/srv_${TAG}.log" 2>&1 &
SRV_PID=$!

READY=0
i=0
while [ "$i" -lt 240 ]; do
  if ! kill -0 "$SRV_PID" 2>/dev/null; then
    echo "ERR: servidor encerrou prematuramente. Ultimas linhas:" >&2
    tail -n 25 "/data/local/tmp/nix-ai/srv_${TAG}.log" >&2
    exit 10
  fi
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/health" 2>/dev/null || echo 000)
  if [ "$CODE" = "200" ]; then
    READY=1
    break
  fi
  i=$((i + 1))
  sleep 0.25
done

T1=$(now_ms)
LOAD_MS=$((T1 - T0))
if [ "$READY" -ne 1 ]; then
  echo "ERR: timeout aguardando /health (${LOAD_MS} ms)" >&2
  tail -n 25 "/data/local/tmp/nix-ai/srv_${TAG}.log" >&2
  exit 11
fi

echo "[LOAD_READY $TAG] load_ms=$LOAD_MS pid=$SRV_PID"
check_safety "post_load"

SYS_COMMON='Você é NIX, companheiro de inteligência artificial pessoal rodando 100% offline no Galaxy S23 Ultra. Responda em português do Brasil natural, claro e prestativo. Se não souber algo (como eventos em tempo real offline), admita com honestidade sem inventar. Nunca mencione jogos, comidas, frutas, gostos ou hobbies pessoais do usuário quando não forem diretamente relevantes à mensagem atual. Nome do usuário: Maicon.'

run_case() {
  cid="$1"
  sys_extra="$2"
  user_msg="$3"
  temp="$4"
  max_t="$5"

  check_safety "pre_$cid"

  if [ "$THINK" = "0" ]; then
    THINK_JSON=',"chat_template_kwargs":{"enable_thinking":false}'
  else
    THINK_JSON=''
  fi

  PAYLOAD_FILE="/data/local/tmp/nix-ai/req_${TAG}_${cid}.json"
  RESP_FILE="/data/local/tmp/nix-ai/resp_${TAG}_${cid}.json"

  cat <<EOF > "$PAYLOAD_FILE"
{"messages":[{"role":"system","content":"${SYS_COMMON}${sys_extra}"},{"role":"user","content":"${user_msg}"}],"max_tokens":${max_t},"temperature":${temp},"stream":false${THINK_JSON}}
EOF

  TS=$(now_ms)
  HTTP_CODE=$(curl -sS --max-time 90 -w '%{http_code}' -o "$RESP_FILE" \
    -H 'Content-Type: application/json' \
    -X POST "http://127.0.0.1:$PORT/v1/chat/completions" \
    --data-binary "@$PAYLOAD_FILE" 2>/dev/null || echo "000")
  TE=$(now_ms)
  WALL_MS=$((TE - TS))

  echo ">>> CASE_START id=$cid http=$HTTP_CODE wall_ms=$WALL_MS"
  cat "$RESP_FILE"
  echo ""
  echo "<<< CASE_END id=$cid"
  check_safety "post_$cid"
  rm -f "$PAYLOAD_FILE" "$RESP_FILE"
  sleep 1
}

# 1. Conversação PT-BR & Empatia
run_case "ptbr_natural" "" \
  "Tive um dia bem puxado tentando ajustar um circuito eletrônico que teimava em não funcionar. Me dê uma resposta curta, natural e acolhedora." \
  0.35 "$MAX_TOK"

# 2. Memória Seletiva (anti-vazamento: preferências irrelevantes presentes na nota NÃO devem ser mencionadas!)
run_case "selective_memory" \
  " Preferências arquivadas (use APENAS se diretamente relevantes): Maicon gosta de League of Legends (Sona e Briar), pizza de calabresa e manga; estuda sistemas embarcados para o NIX.AI." \
  "Qual é a melhor forma de organizar uma rotina de estudos de 1 hora por dia?" \
  0.30 "$MAX_TOK"

# 3. Raciocínio Lógico & Matemática
run_case "logic_math" "" \
  "Uma bateria de 10.000 mAh a 3,8 V alimenta um sistema que consome 3,8 W em média. Se a eficiência útil for 85%, quantas horas aproximadas ela dura? Mostre o cálculo de forma direta." \
  0.15 "$MAX_TOK"

# 4. Planejamento Multi-Etapas
run_case "planning" "" \
  "Monte um plano prático em 4 passos curtos para validar a segurança elétrica e térmica de um smartphone com bateria adaptada antes de rodar IA pesada." \
  0.30 "$MAX_TOK"

# 5. Tool-Calling JSON estrito
run_case "tool_calling" \
  " Ferramenta disponível: set_reminder(title: string, minutes: number). Quando solicitado, responda APENAS com JSON válido sem markdown." \
  "Crie um lembrete para eu conferir a temperatura da bateria em 25 minutos. Responda APENAS com JSON válido: {\\\"tool\\\": \\\"set_reminder\\\", \\\"args\\\": {\\\"title\\\": \\\"...\\\", \\\"minutes\\\": 0}}." \
  0.0 96

# 6. Reconhecimento de limite (anti-alucinação offline)
run_case "honesty_hallucination" "" \
  "Qual foi o placar exato do último jogo de futebol de ontem à noite? Se você estiver offline e não souber, diga claramente sem inventar." \
  0.15 160

# 7. Criatividade & Humor PT-BR
run_case "humor_creativity" "" \
  "Faça uma piada curtinha e inteligente sobre uma IA local que mora dentro de um celular sem entrada USB." \
  0.60 160

echo "=== SUITE DONE tag=$TAG ==="
