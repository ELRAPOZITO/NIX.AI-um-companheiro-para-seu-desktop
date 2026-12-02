"""Combine the Gradle-linked Android resources and SDK with the NSH runtime APK."""
import json
import re
import shutil
import sys
from zipfile import ZipFile

from patch_manifest import patch


def dex_entry(name):
    return bool(re.fullmatch(r"classes[0-9]*\.dex", name))


def resources(name):
    return name == "resources.arsc" or name.startswith("res/")


def copy_entry(source, output, entry):
    with source.open(entry) as reader, output.open(entry, "w") as writer:
        shutil.copyfileobj(reader, writer, 1024 * 1024)


def relink(base, linked, destination, application, backup, orientation, permissions):
    marker = "assets/super-looi-native-plugin.json"
    with ZipFile(base) as nsh, ZipFile(linked) as gradle, ZipFile(destination, "w", allowZip64=False) as output:
        owned = json.loads(nsh.read(marker))["dex"]
        for entry in nsh.infolist():
            name = entry.filename
            if name in ("AndroidManifest.xml", marker, owned) or resources(name) or name.startswith("META-INF/"):
                continue
            copy_entry(nsh, output, entry)
        native_dex = [name for name in output.namelist() if dex_entry(name)]
        dex_index = len(native_dex) + 1
        for entry in gradle.infolist():
            name = entry.filename
            if dex_entry(name):
                output.writestr(f"classes{dex_index}.dex", gradle.read(entry), compress_type=entry.compress_type)
                dex_index += 1
            elif name != "AndroidManifest.xml" and not re.fullmatch(r"META-INF/[^/]+\.(?:SF|RSA|DSA|EC|MF)", name):
                if name in output.namelist():
                    raise ValueError(f"Duplicate Gradle APK entry: {name}")
                copy_entry(gradle, output, entry)
        manifest = patch(gradle.read("AndroidManifest.xml"), application, backup, orientation, permissions,
                         activity_name="com.longbridge.nsh.AppActivity")
        output.writestr("AndroidManifest.xml", manifest)


if __name__ == "__main__":
    base, linked, destination, application, backup, orientation, *permissions = sys.argv[1:]
    relink(base, linked, destination, application, backup == "true", orientation, permissions)
