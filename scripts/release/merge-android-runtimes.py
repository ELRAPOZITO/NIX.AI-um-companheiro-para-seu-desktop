"""Empacota os dois motores do llama.cpp preservando o alinhamento ELF original."""
from pathlib import Path
import re
import shutil
import subprocess
import sys


def dynamic_names(path):
    table = subprocess.check_output(["readelf", "-dW", path], text=True)
    return set(re.findall(r"\((?:NEEDED|SONAME)\).*?\[(.*?)\]", table))


def package(cpu, htp, out):
    if any(out.iterdir()):
        raise ValueError("O destino deve estar vazio")
    for runtime in (cpu, htp):
        for name in ("libnix_server.so", "libllama.so", "libggml.so", "llama.cpp-LICENSE"):
            if not (runtime / name).is_file():
                raise FileNotFoundError(runtime / name)
    if (cpu / "llama.cpp-LICENSE").read_bytes() != (htp / "llama.cpp-LICENSE").read_bytes():
        raise ValueError("Licenças diferentes nos dois motores")
    for src in [*cpu.glob("lib*.so"), cpu / "llama.cpp-LICENSE"]:
        shutil.copy2(src, out / src.name)
    # Nomes independentes impedem que o motor ARM básico dependa do driver Qualcomm.
    # A biblioteca do DSP mantém o nome esperado pelo firmware.
    dsp = "libggml-htp-v73.so"
    shutil.copy2(htp / dsp, out / dsp)
    libs = [p for p in htp.glob("lib*.so") if p.name not in (dsp, "libnix_sherpa_jni.so")]
    rename = {p.name: p.name.replace("libggml", "libggmq").replace("libllama", "libllamq")
              .replace("libmtmd", "libmtmq").replace("libnix_server", "libnix_tensor") for p in libs}
    for src in libs:
        dest = out / rename[src.name]
        if dest.exists() or dest.name == src.name or len(dest.name) != len(src.name):
            raise ValueError(src.name)
        original = dynamic_names(src)
        sections = subprocess.check_output(["readelf", "-SW", src], text=True)
        match = re.search(r"\.dynstr\s+STRTAB\s+\w+\s+(\w+)\s+(\w+)", sections)
        if not match:
            raise ValueError("Tabela ELF ausente em " + src.name)
        start, size = (int(x, 16) for x in match.groups())
        data = bytearray(src.read_bytes())
        strings = bytes(data[start:start + size]).split(b"\0")
        # Somente entradas de mesmo tamanho na tabela de nomes dinâmicos.
        mapping = {x.encode(): rename[x].encode() for x in original if x in rename}
        data[start:start + size] = b"\0".join(mapping.get(s, s) for s in strings)
        dest.write_bytes(data)
        if dynamic_names(dest) != {rename.get(n, n) for n in original}:
            raise ValueError("Dependência inválida em " + dest.name)
    for name in ("libnix_tensor.so", "libggmq-hexagon.so", "libggml-cpu-android_armv8.0_1.so"):
        if not (out / name).is_file():
            raise FileNotFoundError(name)


if __name__ == "__main__":
    package(*(Path(arg) for arg in sys.argv[1:]))
