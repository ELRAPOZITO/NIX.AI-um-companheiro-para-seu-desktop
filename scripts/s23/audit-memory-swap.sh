#!/system/bin/sh
set -u

echo "=== 1. /proc/meminfo (key fields) ==="
grep -E '^(MemTotal|MemFree|MemAvailable|Buffers|Cached|SwapCached|Active|Inactive|SwapTotal|SwapFree|Dirty|Writeback|AnonPages|Mapped|Shmem|KReclaimable|Slab|SReclaimable|Zswap|Zswapped|CommitLimit|Committed_AS):' /proc/meminfo

echo "=== 2. /proc/swaps ==="
cat /proc/swaps 2>&1

echo "=== 3. zRAM sysfs (/sys/block/zram*) ==="
for z in /sys/block/zram*; do
  [ -d "$z" ] || continue
  echo "--- $z ---"
  for f in disksize mem_limit comp_algorithm max_comp_streams mm_stat bd_stat io_stat backing_dev; do
    if [ -r "$z/$f" ]; then
      echo "$f: $(cat "$z/$f" 2>&1)"
    else
      echo "$f: <unreadable>"
    fi
  done
done

echo "=== 4. Samsung RAM Plus / zram / lmkd properties ==="
getprop | grep -iE 'ramplus|zram|swap|lmk|mem|mglru' | sort

echo "=== 5. /proc/sys/vm/* (readable subset) ==="
for f in swappiness vfs_cache_pressure page-cluster watermark_scale_factor overcommit_memory extra_free_kbytes; do
  if [ -r "/proc/sys/vm/$f" ]; then
    echo "vm.$f = $(cat "/proc/sys/vm/$f" 2>&1)"
  else
    echo "vm.$f = <unreadable>"
  fi
done

echo "=== 6. PSI Memory Pressure (/proc/pressure/memory) ==="
cat /proc/pressure/memory 2>&1 || true

echo "=== 7. Settings Global / System RAM Plus ==="
settings list global 2>/dev/null | grep -iE 'ram_expand|zram|swap|ramplus' || true
settings list system 2>/dev/null | grep -iE 'ram_expand|zram|swap|ramplus' || true

echo "=== 8. Battery & Thermal baseline ==="
dumpsys battery 2>/dev/null | head -n 36 | grep -E '^  (level|voltage|temperature|current now|status):'
echo "cpu=$(cat /sys/class/thermal/thermal_zone14/temp 2>/dev/null) gpu=$(cat /sys/class/thermal/thermal_zone40/temp 2>/dev/null) npu=$(cat /sys/class/thermal/thermal_zone21/temp 2>/dev/null)"

echo "=== 9. UFS 4.0 Read Speed Test (512 MB from existing gemma-4-E4B, cached vs uncached indicator) ==="
MODEL=/sdcard/Android/data/com.nixdesk.app.nora/files/models/gemma-4-E4B-it-Q4_0.gguf
if [ -f "$MODEL" ]; then
  dd if="$MODEL" of=/dev/null bs=4194304 count=256 2>&1
fi
