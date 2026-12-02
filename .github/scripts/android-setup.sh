#!/usr/bin/env bash
set -euo pipefail

nsh_revision=f4d68f7f9f31eb7b3ecc8a4cbc31096d5c6238a1

install_sdkmanager() {
  local archive="$RUNNER_TEMP/nix-command-line-tools.zip"
  curl -fLsS --retry 3 -o "$archive" https://dl.google.com/android/repository/commandlinetools-linux-15859902_latest.zip
  printf '%s  %s\n' 4e4c464f145a7512b57d088ac6c278c03c9eea610886b35a5e0804e74eedf583 "$archive" | sha256sum -c -
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  unzip -q "$archive" -d "$ANDROID_HOME/cmdline-tools"
  mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -- "$archive"
  sdkmanager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
  (set +o pipefail; yes | "$sdkmanager" --sdk_root="$ANDROID_HOME" --licenses >/dev/null)
}

if [[ ${1:-} == verify-tools ]]; then
  sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
  if [[ -z "$sdk" || ! -x "$sdk/build-tools/36.0.0/apksigner" ||
        ! -x "$sdk/build-tools/36.0.0/aapt2" || ! -x "$sdk/build-tools/36.0.0/zipalign" ]]; then
    export ANDROID_HOME="$RUNNER_TEMP/nix-verification-sdk"
    install_sdkmanager
    "$sdkmanager" --sdk_root="$ANDROID_HOME" 'build-tools;36.0.0'
    sdk=$ANDROID_HOME
  fi
  printf 'ANDROID_HOME=%s\nANDROID_SDK_ROOT=%s\n' "$sdk" "$sdk" >> "$GITHUB_ENV"
  "$sdk/build-tools/36.0.0/apksigner" version
  exit
fi

if [[ ${1:-} == nsh ]]; then
  checkout="$HOME/.cache/super-looi/nsh/$nsh_revision"
  mkdir -p "$checkout"
  git init -q "$checkout"
  git -C "$checkout" fetch -q --depth=1 https://github.com/longbridge/nsh.git "$nsh_revision"
  git -C "$checkout" checkout -q --detach FETCH_HEAD
  test "$(git -C "$checkout" rev-parse HEAD)" = "$nsh_revision"
  cd "$checkout"
  cargo build --locked -p nsh-cli
  target/debug/nsh --version | grep -F "nsh 0.5.0 (${nsh_revision:0:7})"
  cargo xtask android --abi arm64-v8a --verbose
  runtime="$RUNNER_TEMP/nix-runtime"
  mkdir -p "$runtime/android"
  ln -s "$checkout/target/android/debug" "$runtime/android/release"
  test -s "$runtime/android/release/classes.dex"
  test -s "$runtime/android/release/lib/arm64-v8a/libnsh.so"
  printf 'NSH_CLI_PATH=%s\nNSH_RUNTIME=%s\n' "$checkout/target/debug/nsh" "$runtime" >> "$GITHUB_ENV"
  df -h "$RUNNER_TEMP"
  exit
fi

# Estes SDKs preinstalados pertencem apenas à imagem descartável do runner.
if [[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]; then
  sudo rm -rf -- /usr/share/dotnet /opt/ghc /usr/local/.ghcup /usr/local/lib/android
fi
sudo apt-get update -qq
sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  git curl ca-certificates build-essential pkg-config python3 clang libclang-dev lld cmake \
  libssl-dev libdbus-1-dev libudev-dev libasound2-dev zlib1g-dev zip unzip bzip2

npm install --global pnpm@9.15.9
rustup toolchain install "$RUSTUP_TOOLCHAIN" --profile minimal --target aarch64-linux-android
node --version
pnpm --version
rustc --version
java -version

install_sdkmanager
"$sdkmanager" --sdk_root="$ANDROID_HOME" 'platform-tools' 'platforms;android-35' \
  'build-tools;35.0.0' 'build-tools;36.0.0' 'ndk;28.2.13676358'
printf '%s\n%s\n' "$ANDROID_HOME/platform-tools" "$ANDROID_HOME/cmdline-tools/latest/bin" >> "$GITHUB_PATH"
"$sdkmanager" --sdk_root="$ANDROID_HOME" --list_installed
df -h "$RUNNER_TEMP"
