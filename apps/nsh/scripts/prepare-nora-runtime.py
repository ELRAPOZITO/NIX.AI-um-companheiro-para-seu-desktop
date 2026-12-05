"""Prepare the verified llama.cpp b12992 Android runtime for the Nora APK overlay."""
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path
from tempfile import TemporaryDirectory

archive, output = map(Path, sys.argv[1:])
with archive.open("rb") as file:
    if hashlib.file_digest(file, "sha256").hexdigest() != "1558d24da45fc10184d6161640829a73769fccca83e75c554c1ff2516b3d66aa":
        raise SystemExit("O runtime Android precisa ser o b12992 oficial.")

readelf = Path(os.environ["ANDROID_NDK_HOME"]) / "toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf"
license_file = Path(__file__).resolve().parent.parent / "native/licenses/nora/llama.cpp-LICENSE"
with TemporaryDirectory() as temp, tarfile.open(archive, "r:gz") as package:
    package.extractall(temp, filter="data")
    engine = next(Path(temp).rglob("llama-completion"))
    runtime = engine.parent
    output.mkdir(parents=True, exist_ok=True)
    pending = [engine, *runtime.glob("libggml-cpu*.so")]
    written = set()
    while pending:
        binary = pending.pop()
        if binary.name in written:
            continue
        written.add(binary.name)
        name = "libnix_completion.so" if binary == engine else binary.name
        shutil.copyfile(binary, output / name)
        dynamic = subprocess.check_output([readelf, "-d", binary], text=True)
        for needed in re.findall(r"\(NEEDED\).*?\[(.*?)\]", dynamic):
            library = runtime / needed
            if library.is_file():
                pending.append(library)
            elif needed not in {"liblog.so", "libandroid.so", "libdl.so", "libm.so", "libc.so", "libz.so"}:
                raise SystemExit(f"Biblioteca do runtime ausente: {needed}")
    shutil.copyfile(license_file, output / license_file.name)
