#!/usr/bin/env bash
set -euo pipefail
apk=${1:?APK}
version=${2:?version}
build=${3:?build}
google_home=${4:-}
android_tools="${ANDROID_HOME:?Android SDK}/build-tools/36.0.0"
expected_cert=71238ad03550bc2f4d024487e988613ed6b272190bbca64f533655020848e467
report=$("$android_tools/apksigner" verify --print-certs "$apk")
[[ "$(sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: //p' <<<"$report")" == "$expected_cert" ]]
"$android_tools/zipalign" -c -P 16 4 "$apk"
metadata=$("$android_tools/aapt2" dump badging "$apk")
grep -Fq "package: name='com.nixdesk.app.teste' versionCode='$build' versionName='$version'" <<<"$metadata"
grep -Fxq "native-code: 'arm64-v8a'" <<<"$metadata"
if [[ "$build" -ge 27 ]]; then
    grep -Fxq "application-label:'NIX.AI'" <<<"$metadata"
    orientation_xml=$("$android_tools/aapt2" dump xmltree --file AndroidManifest.xml "$apk")
    grep -Fq 'screenOrientation(0x0101001e)=13' <<<"$orientation_xml"
    grep -Fq 'android.intent.action.TTS_SERVICE' <<<"$orientation_xml"
fi
if grep -Fxq application-debuggable <<<"$metadata"; then exit 1; fi
if [[ -n "$google_home" ]]; then
    xml=$("$android_tools/aapt2" dump xmltree --file AndroidManifest.xml "$apk")
    has_home=false
    if grep -Fq 'com.superlooi.nsh.NixHomeConsentActivity' <<<"$xml"; then has_home=true; fi
    [[ "$has_home" == "$google_home" ]]
fi
unzip -tq "$apk"
sha256sum "$apk"
