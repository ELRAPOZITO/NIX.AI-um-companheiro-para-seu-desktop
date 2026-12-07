"""Prepare the verified llama.cpp Android ARM64 runtime (b13045 Snapdragon HTP/OpenCL/CPU or b12992 legacy) for the NIX APK overlay."""
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path
from tempfile import TemporaryDirectory

VERIFIED_ARCHIVES = {
    # llama-b13045-bin-android-arm64-snapdragon.tar.gz (CPU + Adreno OpenCL + Qualcomm Hexagon HTP v73 + llama-server + mtmd)
    "snapdragon-b13045": "llama-server",
    # llama-b12992-bin-android-arm64.tar.gz (legacy CPU-only)
    "1558d24da45fc10184d6161640829a73769fccca83e75c554c1ff2516b3d66aa": "llama-completion",
}

ALLOWED_SYSTEM_LIBS = {
    "liblog.so",
    "libandroid.so",
    "libdl.so",
    "libm.so",
    "libc.so",
    "libz.so",
    "libOpenCL.so",
    "libgcc.so",
}

archive, output = map(Path, sys.argv[1:])
with archive.open("rb") as file:
    digest = hashlib.file_digest(file, "sha256").hexdigest()

ndk = os.environ.get("ANDROID_NDK_HOME") or "/home/nixdev/Android/Sdk/ndk/28.2.13676358"
readelf = Path(ndk) / "toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf"
license_file = Path(__file__).resolve().parent.parent / "native/licenses/nora/llama.cpp-LICENSE"

with TemporaryDirectory() as temp, tarfile.open(archive, "r:gz") as package:
    package.extractall(temp, filter="data")
    temp_path = Path(temp)

    if digest == "1558d24da45fc10184d6161640829a73769fccca83e75c554c1ff2516b3d66aa":
        engine = next(temp_path.rglob("llama-completion"))
        engine_target_name = "libnix_completion.so"
        runtime = engine.parent
        seeds = [engine, *runtime.glob("libggml-cpu*.so")]
    else:
        server_matches = list(temp_path.rglob("bin/llama-server"))
        if not server_matches:
            raise SystemExit(f"Arquivo não reconhecido (sha256={digest}): bin/llama-server ausente.")
        engine = server_matches[0]
        engine_target_name = "libnix_server.so"
        runtime = engine.parent.parent / "lib"
        seeds = [engine]
        for extra in ("libggml-cpu.so", "libggml-hexagon.so", "libggml-htp-v73.so", "libggml-opencl.so"):
            candidate = runtime / extra
            if candidate.is_file():
                seeds.append(candidate)

    if output.exists():
        shutil.rmtree(output)
    output.mkdir(parents=True, exist_ok=True)

    pending = list(seeds)
    written = set()
    while pending:
        binary = pending.pop()
        if binary.name in written:
            continue
        written.add(binary.name)
        name = engine_target_name if binary == engine else binary.name
        shutil.copyfile(binary, output / name)
        if binary == engine:
            os.chmod(output / name, 0o755)
        dynamic = subprocess.check_output([str(readelf), "-d", str(binary)], text=True)
        for needed in re.findall(r"\(NEEDED\).*?\[(.*?)\]", dynamic):
            library = runtime / needed
            if library.is_file():
                pending.append(library)
            elif needed not in ALLOWED_SYSTEM_LIBS:
                raise SystemExit(f"Biblioteca do runtime ausente: {needed} (exigida por {binary.name})")

    shutil.copyfile(license_file, output / license_file.name)
    print(f"Runtime preparado em {output} ({len(written)} binários/libs, sha256={digest[:12]}...)")
