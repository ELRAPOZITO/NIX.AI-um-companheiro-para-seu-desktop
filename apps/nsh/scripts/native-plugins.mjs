import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  lstatSync,
  readlinkSync,
  unlinkSync,
  copyFileSync,
  cpSync,
  renameSync,
} from "node:fs";
import { dirname, resolve, join, delimiter } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { codexBinary, codexCodeModeBinary, linuxCache, linuxLock } from "./prepare-linux-shell.mjs";
import { cache as sherpaCache } from "./prepare-sherpa-kws.mjs";

const app = resolve(import.meta.dirname, ".."),
  bin = join(app, "scripts/native-bin");
const androidIcons = join(app, "native/android/icons");
const androidExtraRes = join(app, "native/android/res");
const officialIconPackages = new Set(["com.nixdesk.app.nora", "com.nixdesk.app.nora.universal", "com.nixdesk.app.duo.npu", "com.nixdesk.app.duo.universal"]);
const config = JSON.parse(
  readFileSync(join(app, "native/plugins.json"), "utf8"),
);
const credentialArtifacts = [
  ["googleid.aar", "https://dl.google.com/dl/android/maven2/com/google/android/libraries/identity/googleid/googleid/1.1.1/googleid-1.1.1.aar", "0299fc0e5218b5c76623ef8cbebb9fbd164d03ed4b487b418de9a34f2be98db9"],
  ["credentials.aar", "https://dl.google.com/dl/android/maven2/androidx/credentials/credentials/1.3.0/credentials-1.3.0.aar", "b33c1a3e2d41fc3a163dd161d3334d2510d9b2086ed923c60a6f79ee22b78984"],
  ["kotlin-stdlib.jar", "https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/kotlin-stdlib/1.9.24/kotlin-stdlib-1.9.24.jar", "858b902696da9cf585ab9d98ffc1c2712269828354dfe9107e3711b084a36468"],
  ["commons-compress-1.25.0.jar", "https://repo1.maven.org/maven2/org/apache/commons/commons-compress/1.25.0/commons-compress-1.25.0.jar", "d0ec8014ebbb0749f471803122b21796afddf2e98e194e4374622e5fbaf69f49"],
];
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.status !== 0)
    throw new Error(
      `${command} native plugin failed: ${[result.stdout, result.stderr, result.error?.message].filter(Boolean).join("\n") || result.status}`,
    );
  return result.stdout;
}
export function prepareAndroidCredentialArtifacts() {
  const cache = join(homedir(), ".cache", "nix-google-sdk");
  mkdirSync(cache, { recursive: true });
  const matchesDigest = (path, sha256) => existsSync(path) && createHash("sha256").update(readFileSync(path)).digest("hex") === sha256;
  const missing = credentialArtifacts.filter(([name, , sha256]) => !matchesDigest(join(cache, name), sha256));
  if (missing.length === 0) return cache;
  const downloads = mkdtempSync(join(cache, "download-"));
  try {
    for (const [name, url, sha256] of missing) {
      const artifact = join(downloads, name);
      console.log(`Preparando dependência Android ${name}`);
      run("curl", ["-fsSL", "--retry", "3", "--retry-all-errors", "--connect-timeout", "15", "--max-time", "45", "-o", artifact, url]);
      if (!matchesDigest(artifact, sha256)) throw new Error(`Invalid Android credential artifact: ${name}`);
      renameSync(artifact, join(cache, name));
    }
  } finally {
    rmSync(downloads, { recursive: true, force: true });
  }
  return cache;
}

function androidCredentialJars(work) {
  const cache = prepareAndroidCredentialArtifacts();
  return credentialArtifacts.map(([name]) => {
    const artifact = join(work, name);
    copyFileSync(join(cache, name), artifact);
    if (name.endsWith(".jar")) return artifact;
    const jar = join(work, name.replace(/\.aar$/, ".jar"));
    run("python3", ["-c", "import pathlib, sys, zipfile; pathlib.Path(sys.argv[2]).write_bytes(zipfile.ZipFile(sys.argv[1]).read('classes.jar'))", artifact, jar]);
    return jar;
  });
}
/** App-local SDK overlay registers a pre-sign plugin without editing NSH,
 * the installed SDK, or Expo prebuild outputs. */
export function nativePluginEnvironment(buildVariables = {}, targets = {}) {
  const env = { ...process.env, ...buildVariables, LOOI_SHERPA_CACHE_DIR: sherpaCache, LOOI_LINUX_CACHE_DIR: linuxCache };
  if (env.JAVA_HOME)
    env.PATH = join(env.JAVA_HOME, "bin") + delimiter + env.PATH;
  if (targets.ios) env.PATH = bin + delimiter + env.PATH;
  if (targets.iosSimulator) {
    env.PATH = bin + delimiter + env.PATH;
    if (targets.iosDevelopment) {
      // NSH rewrites the development host plist on every run, but signs it
      // only when its binary changed. Force signing so the plist is patched.
      for (const path of [
        ".nsh/ios/NshDev.app/_CodeSignature",
        ".nsh/test/ios/ios/NshDev.app/_CodeSignature",
      ])
        rmSync(join(app, path), { recursive: true, force: true });
    }
    const applicationIdentifier = targets.iosReleaseSimulator
      ? config.iosSimulator.releaseApplicationIdentifier
      : config.iosSimulator.applicationIdentifier;
    if (!applicationIdentifier)
      throw new Error("Missing simulator application identity");
    const content = `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>application-identifier</key><string>${applicationIdentifier}</string><key>keychain-access-groups</key><array><string>${applicationIdentifier}</string></array></dict></plist>`;
    const digest = createHash("sha256")
      .update(content)
      .digest("hex")
      .slice(0, 16);
    const entitlements = join(
      app,
      `.nsh/native-simulator-${digest}.entitlements`,
    );
    mkdirSync(dirname(entitlements), { recursive: true });
    if (!existsSync(entitlements)) writeFileSync(entitlements, content);
    // Match Xcode's Simulated.xcent section. A device entitlement signature
    // on an ad-hoc simulator host prevents launch on current simulators.
    env.CARGO_TARGET_AARCH64_APPLE_IOS_SIM_RUSTFLAGS = [
      env.CARGO_TARGET_AARCH64_APPLE_IOS_SIM_RUSTFLAGS,
      `-Clink-arg=-Wl,-sectcreate,__TEXT,__entitlements,${entitlements}`,
    ]
      .filter(Boolean)
      .join(" ");
  }
  if (!targets.android) return env;
  const pluginHash = createHash("sha256").update(JSON.stringify(config));
  for (const source of [
    "scripts/native-plugins.mjs", "native/android/merge_apk.py", "native/android/patch_manifest.py",
    "native/android/com/superlooi/nsh/SuperLooiApplication.java",
    "native/android/com/superlooi/nsh/MotionSensor.java",
    "native/android/com/superlooi/nsh/NixBatteryMonitor.java",
    "native/android/com/superlooi/nsh/NixHardwareTelemetry.java",
    "native/android/com/superlooi/nsh/NixReminderReceiver.java",
    "native/android/com/superlooi/nsh/NixNotificationListener.java",
    "native/android/com/superlooi/nsh/NixSystemCompanion.java",
    "native/android/com/superlooi/nsh/NixSketchPad.java",
    "native/android/com/superlooi/nsh/GoogleCredential.java",
    "native/android/com/superlooi/nsh/NixWelcomeSpeech.java",
    "native/android/com/superlooi/nsh/NixDuo.java",
    "duo/amber.js", "duo/index.html", "duo/tokens.css", "duo/aparencia.css", "duo/luz.css",
    ...readdirSync(join(app,"duo/assets")).sort().map(name => "duo/assets/" + name),
    "native/android/com/superlooi/nsh/NixSherpaJni.java",
    "native/android/com/superlooi/nsh/NixAudioPipeline.java",
    "native/android/com/superlooi/nsh/NixNora.java",
    "native/android/com/superlooi/nsh/NixModelDownloader.java",
    "native/android/com/superlooi/nsh/NixApkUpdate.java",
    "native/android/com/superlooi/nsh/NixDisplayMode.java",
    "native/android/com/superlooi/nsh/NixDeviceActions.java",
    "native/android/com/superlooi/nsh/NixVoicePackPlayer.java",
    "native/android/com/superlooi/nsh/NixWakeWordService.java",
    "native/android/com/superlooi/nsh/NixDockDreamService.java",
    "native/android/com/superlooi/nsh/NixVoiceInteractionService.java",
    "native/android/com/superlooi/nsh/NixVoiceInteractionSessionService.java",
    "native/android/com/superlooi/nsh/NixVoiceInteractionSession.java",
    "native/android/com/superlooi/nsh/NixLanSatellite.java",
    "native/android/res/xml/nix_voice_interaction_service.xml",
    "native/android/com/superlooi/nsh/MiotLoginDialog.java", "native/android/com/superlooi/nsh/CameraMedia.java", "native/android/com/superlooi/nsh/DeviceCameraBridge.java",
    "native/android/home/NixGoogleHome.kt", "native/android/home/build.gradle", "native/android/home/settings.gradle", "native/android/home/gradle.properties", "native/android/home/relink.py",
    "native/linux/sources.lock.json",
    ...readdirSync(join(app,"native/linux/licenses")).map(name=>`native/linux/licenses/${name}`),
  ]) pluginHash.update(readFileSync(join(app,source)));
  pluginHash.update(readFileSync(resolve(app, "../../assets/brand/nix-app-icon.png")));
  for (const directory of readdirSync(androidIcons).sort()) {
    for (const filename of readdirSync(join(androidIcons, directory)).sort()) {
      pluginHash.update(directory).update(filename).update(readFileSync(join(androidIcons, directory, filename)));
    }
  }
  pluginHash.update(env.NIX_GOOGLE_HOME_SDK ? "home-sdk:on" : "home-sdk:off");
  if (env.NIX_NORA_RUNTIME_DIR) {
    for (const name of readdirSync(env.NIX_NORA_RUNTIME_DIR).sort()) {
      pluginHash.update(name).update(readFileSync(join(env.NIX_NORA_RUNTIME_DIR, name)));
    }
  }
  const pluginStamp = join(app,".nsh/android-plugin.stamp"), digest = pluginHash.digest("hex");
  if (!existsSync(pluginStamp) || readFileSync(pluginStamp,"utf8") !== digest) {
    for (const stamp of [".nsh/android/runtime.stamp", ".nsh/test/android/runtime.stamp"])
      rmSync(join(app,stamp),{force:true});
    mkdirSync(dirname(pluginStamp),{recursive:true});
    writeFileSync(pluginStamp,digest);
  }
  if (env.NIX_GOOGLE_HOME_SDK) {
    for (const required of [
      "com/google/android/gms/play-services-home/17.12.0",
      "com/google/android/gms/play-services-home-types/17.12.0",
    ]) {
      if (!existsSync(join(env.NIX_GOOGLE_HOME_SDK, required))) {
        throw new Error(`NIX_GOOGLE_HOME_SDK incompleto (ausente ${required}). Restaure home.android.sdk_1_12_0.zip conforme SETUP.md.`);
      }
    }
  }
  const sdk =
    env.NSH_REAL_ANDROID_SDK ??
    env.ANDROID_HOME ??
    env.ANDROID_SDK_ROOT ??
    join(homedir(), "Library/Android/sdk");
  if (!existsSync(join(sdk, "build-tools")))
    throw new Error("Android SDK build-tools directory is missing");
  const overlay = join(app, ".nsh/native-sdk");
  mkdirSync(overlay, { recursive: true });
  const homeManifest = env.NIX_GOOGLE_HOME_SDK ? join(app, ".nsh/nix-home-linked-manifest.xml") : "";
  const captureAapt = join(overlay, "capture-aapt2");
  {
    writeFileSync(captureAapt, `#!/usr/bin/env node\nimport { linkAndroidResources } from ${JSON.stringify(pathToFileURL(import.meta.filename).href)};\nlinkAndroidResources(process.argv.slice(2));\n`, { mode: 0o755 });
    if (homeManifest) rmSync(homeManifest, { force: true });
  }
  const link = (source, target) => {
    try {
      if (!lstatSync(target).isSymbolicLink())
        throw new Error("SDK overlay path is not a symlink");
      if (readlinkSync(target) === source) return;
      unlinkSync(target);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    symlinkSync(source, target);
  };
  for (const name of [
    "platforms",
    "ndk",
    "cmake",
    "cmdline-tools",
    "licenses",
    "emulator",
  ])
    if (existsSync(join(sdk, name))) link(join(sdk, name), join(overlay, name));
  const platformTools = join(overlay, "platform-tools");
  if (existsSync(platformTools) && lstatSync(platformTools).isSymbolicLink()) unlinkSync(platformTools);
  mkdirSync(platformTools, {recursive:true});
  for (const name of readdirSync(join(sdk, "platform-tools")))
    link(name === "adb" ? join(bin,"adb") : join(sdk,"platform-tools",name), join(platformTools,name));
  mkdirSync(join(overlay, "build-tools"), { recursive: true });
  const versions = readdirSync(join(sdk, "build-tools")).filter((version) =>
    existsSync(join(sdk, "build-tools", version, "apksigner")),
  );
  if (!versions.length)
    throw new Error("Android SDK has no complete build-tools installation");
  for (const old of readdirSync(join(overlay, "build-tools"), {
    withFileTypes: true,
  }).filter((entry) => !versions.includes(entry.name)))
    rmSync(join(overlay, "build-tools", old.name), {
      recursive: true,
      force: true,
    });
  for (const version of versions) {
    const tools = join(overlay, "build-tools", version);
    mkdirSync(tools, { recursive: true });
    for (const name of readdirSync(join(sdk, "build-tools", version)))
      link(
        name === "apksigner"
          ? join(bin, "apksigner")
          : name === "aapt2" ? captureAapt
          : join(sdk, "build-tools", version, name),
        join(tools, name),
      );
  }
  return {
    ...env,
    ANDROID_HOME: overlay,
    ANDROID_SDK_ROOT: overlay,
    NSH_REAL_ANDROID_SDK: sdk,
    NIX_ANDROID_LINK_MANIFEST: homeManifest,
    LOOI_ANDROID_DEVICE: targets.androidDevice ?? "",
  };
}

export function linkAndroidResources(args) {
  const sdk = process.env.NSH_REAL_ANDROID_SDK;
  const version = readdirSync(join(sdk, "build-tools"))
    .filter(name => existsSync(join(sdk, "build-tools", name, "aapt2")))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
  const aapt2 = join(sdk, "build-tools", version, "aapt2");
  const manifestIndex = args.indexOf("--manifest");
  let temporary;
  try {
    if (args[0] === "link" && manifestIndex >= 0) {
      let manifest = readFileSync(args[manifestIndex + 1], "utf8");
      if (manifest.includes('android:name="com.longbridge.nsh.AppActivity"')) {
        const packageId = manifest.match(/<manifest[^>]*\bpackage="([^"]+)"/)?.[1];
        const useOfficialIcons = officialIconPackages.has(packageId);
        const hasExtraRes = existsSync(androidExtraRes);
        if (useOfficialIcons || hasExtraRes) {
          temporary = mkdtempSync(join(dirname(args[manifestIndex + 1]), "nix-res-"));
          if (useOfficialIcons) {
            manifest = manifest.replace('android:icon="@mipmap/ic_launcher"',
              'android:icon="@mipmap/nix_launcher" android:roundIcon="@mipmap/nix_launcher_round"');
            const resources = join(temporary, "nix-icons.zip");
            run(aapt2, ["compile", "--dir", androidIcons, "-o", resources]);
            args.push(resources);
          }
          if (hasExtraRes) {
            const extraZip = join(temporary, "nix-extra-res.zip");
            run(aapt2, ["compile", "--dir", androidExtraRes, "-o", extraZip]);
            args.push(extraZip);
            if (!manifest.includes('com.superlooi.nsh.NixVoiceInteractionService')) {
              const visXml =
                '    <service android:name="com.superlooi.nsh.NixVoiceInteractionService" ' +
                'android:permission="android.permission.BIND_VOICE_INTERACTION" android:exported="true">' +
                '<meta-data android:name="android.voice_interaction" android:resource="@xml/nix_voice_interaction_service" />' +
                '<intent-filter><action android:name="android.service.voice.VoiceInteractionService" /></intent-filter>' +
                '</service>\n' +
                '    <service android:name="com.superlooi.nsh.NixVoiceInteractionSessionService" ' +
                'android:permission="android.permission.BIND_VOICE_INTERACTION" android:exported="false" />\n  </application>';
              manifest = manifest.replace("</application>", visXml);
            }
          }
          const path = join(temporary, "AndroidManifest.xml");
          writeFileSync(path, manifest);
          args[manifestIndex + 1] = path;
        }
        if (process.env.NIX_ANDROID_LINK_MANIFEST) writeFileSync(process.env.NIX_ANDROID_LINK_MANIFEST, manifest);
      }
    }
    const result = spawnSync(aapt2, args, { stdio: "inherit" });
    process.exitCode = result.status ?? 1;
  } finally {
    if (temporary) rmSync(temporary, { recursive: true, force: true });
  }
}

export function patchIosApp(target) {
  if (config.orientation !== "landscape")
    throw new Error("Unsupported app orientation");
  const plist = join(target, "Info.plist");
  const archive = join(linuxCache, "ios/rootfs.tar.gz");
  if (!existsSync(archive)) throw new Error("Prepare iSH rootfs before packaging iOS");
  copyFileSync(archive, join(target, "alpine-fakefs.tar.gz"));
  mkdirSync(join(target, "LinuxTools"), { recursive: true });
  copyFileSync(codexBinary, join(target, "LinuxTools/codex"));
  copyFileSync(codexCodeModeBinary, join(target, "LinuxTools/codex-code-mode-host"));
  writeFileSync(join(target, "LinuxTools/version"), `${linuxLock.codex.version}\ncode-mode-host\n`);
  cpSync(join(app,"native/linux/licenses"),join(target,"ThirdPartyLicenses/LinuxShell"),{recursive:true});
  cpSync(join(app,"native/licenses/xiaomi-camera"),join(target,"ThirdPartyLicenses/XiaomiCamera"),{recursive:true});
  run("plutil", ["-replace", "NSLocalNetworkUsageDescription", "-string", config.ios.localNetworkUsageDescription, plist]);
  run("plutil", ["-replace", "NSCameraUsageDescription", "-string", config.ios.cameraUsageDescription, plist]);
  const orientations = [
    "UIInterfaceOrientationLandscapeLeft",
    "UIInterfaceOrientationLandscapeRight",
  ];
  for (const key of [
    "UISupportedInterfaceOrientations",
    "UISupportedInterfaceOrientations~ipad",
  ])
    run("plutil", [
      "-replace", key, "-json", JSON.stringify(orientations), plist,
    ]);
  run("plutil", ["-replace", "UIRequiresFullScreen", "-bool", "YES", plist]);
}

export function signIos(args) {
  const target = args.at(-1);
  if (target?.endsWith(".app") && existsSync(join(target, "Info.plist")))
    patchIosApp(target);
  const result = spawnSync("/usr/bin/codesign", args, { stdio: "inherit" });
  process.exitCode = result.status ?? 1;
}

export function signAndroid(args) {
  const sdk = process.env.NSH_REAL_ANDROID_SDK;
  if (!sdk) throw new Error("Native plugin requires the original Android SDK");
  const version = readdirSync(join(sdk, "build-tools"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .at(-1);
  const tools = join(sdk, "build-tools", version),
    target = args.at(-1);
  if (args[0] === "sign" && target?.endsWith(".apk") && existsSync(target))
    applyAndroidPlugin(resolve(target), sdk, tools);
  const result = spawnSync(join(tools, "apksigner"), args, {
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
}

function applyAndroidPlugin(apk, sdk, tools) {
  const work = mkdtempSync(join(dirname(apk), "looi-plugin-"));
  try {
    const jar = join(sdk, "platforms/android-35/android.jar");
    const source = join(
      app,
      "native/android/com/superlooi/nsh/SuperLooiApplication.java",
    );
    const badging = run(join(tools, "aapt2"), ["dump", "badging", apk]);
    const field = (pattern) => {
      const value = badging.match(pattern)?.[1];
      if (!value) throw new Error("Unsupported Android package metadata");
      return value;
    };
    const packageId = field(/^package: name='([^']+)'/m);
  if (!["com.nixdesk.app", "com.nixdesk.app.teste", "com.nixdesk.app.nora", "com.nixdesk.app.nora.universal", "com.nixdesk.app.duo.npu", "com.nixdesk.app.duo.universal", "com.longbridge.nsh.host"].includes(packageId))
      throw new Error("Native plugin received an unrelated app");
    const min = field(/^(?:minSdkVersion|sdkVersion):'([^']+)'/m);
    const classes = join(work, "classes"),
      dex = join(work, "dex");
    const credentialJars = androidCredentialJars(work);
    mkdirSync(classes);
    mkdirSync(dex);
    run("javac", [
      "-source",
      "8",
      "-target",
      "8",
      "-classpath",
      [jar, ...credentialJars].join(delimiter),
      "-d",
      classes,
      source,
      join(app, "native/android/com/superlooi/nsh/MiotLoginDialog.java"),
      join(app, "native/android/com/superlooi/nsh/CameraMedia.java"),
      join(app, "native/android/com/superlooi/nsh/DeviceCameraBridge.java"),
      join(app, "native/android/com/superlooi/nsh/MotionSensor.java"),
      join(app, "native/android/com/superlooi/nsh/NixBatteryMonitor.java"),
      join(app, "native/android/com/superlooi/nsh/NixHardwareTelemetry.java"),
      join(app, "native/android/com/superlooi/nsh/NixReminderReceiver.java"),
      join(app, "native/android/com/superlooi/nsh/NixNotificationListener.java"),
      join(app, "native/android/com/superlooi/nsh/NixSystemCompanion.java"),
      join(app, "native/android/com/superlooi/nsh/NixSketchPad.java"),
      join(app, "native/android/com/superlooi/nsh/GoogleCredential.java"),
      join(app, "native/android/com/superlooi/nsh/NixWelcomeSpeech.java"),
      join(app, "native/android/com/superlooi/nsh/NixDuo.java"),
      join(app, "native/android/com/superlooi/nsh/NixSherpaJni.java"),
      join(app, "native/android/com/superlooi/nsh/NixAudioPipeline.java"),
      join(app, "native/android/com/superlooi/nsh/NixNora.java"),
      join(app, "native/android/com/superlooi/nsh/NixModelDownloader.java"),
      join(app, "native/android/com/superlooi/nsh/NixApkUpdate.java"),
      join(app, "native/android/com/superlooi/nsh/NixDisplayMode.java"),
      join(app, "native/android/com/superlooi/nsh/NixDeviceActions.java"),
      join(app, "native/android/com/superlooi/nsh/NixVoicePackPlayer.java"),
      join(app, "native/android/com/superlooi/nsh/NixWakeWordService.java"),
      join(app, "native/android/com/superlooi/nsh/NixDockDreamService.java"),
      join(app, "native/android/com/superlooi/nsh/NixVoiceInteractionService.java"),
      join(app, "native/android/com/superlooi/nsh/NixVoiceInteractionSessionService.java"),
      join(app, "native/android/com/superlooi/nsh/NixVoiceInteractionSession.java"),
      join(app, "native/android/com/superlooi/nsh/NixLanSatellite.java"),
    ]);
    run(join(tools, "d8"), [
      "--lib",
      jar,
      "--min-api",
      min,
      "--output",
      dex,
      ...credentialJars,
      ...readdirSync(join(classes, "com/superlooi/nsh"))
        .filter((name) => name.endsWith(".class"))
        .map((name) => join(classes, "com/superlooi/nsh", name)),
    ]);
    const merged = join(work, "merged.apk");
    // Stream large native debug libraries; never hold an APK in JS memory.
    run("python3", [
      "-B",
      join(app, "native/android/merge_apk.py"),
      apk,
      join(dex, "classes.dex"),
      merged,
      config.android.application,
      String(config.android.allowBackup),
      config.android.orientation ?? config.orientation,
      ...(config.android.permissions ?? []),
    ]);
    const input = process.env.NIX_ANDROID_LINK_MANIFEST && packageId !== "com.longbridge.nsh.host"
      ? relinkGoogleHome(work, sdk, merged, badging, packageId, min) : merged;
    run(join(tools, "zipalign"), ["-P", "16", "-f", "4", input, apk]);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function relinkGoogleHome(work, sdk, merged, badging, packageId, minSdk) {
  const module = join(app, "native/android/home");
  const project = join(work, "home-build");
  const main = join(project, "src/main");
  const manifest = readFileSync(process.env.NIX_ANDROID_LINK_MANIFEST, "utf8");
  const packageAttribute = ` package="${packageId}"`;
  if (!manifest.includes(packageAttribute)) throw new Error("Google Home Android manifest does not match the NSH package");
  const versionCode = badging.match(/versionCode='([0-9]+)'/)?.[1];
  const versionName = badging.match(/versionName='([^']+)'/)?.[1];
  const targetSdk = badging.match(/^targetSdkVersion:'([0-9]+)'/m)?.[1];
  if (!versionCode || !versionName || !targetSdk) throw new Error("Google Home Android version metadata is missing");
  mkdirSync(join(main, "kotlin"), { recursive: true });
  mkdirSync(join(main, "java"), { recursive: true });
  for (const file of ["build.gradle", "settings.gradle", "gradle.properties"]) {
    copyFileSync(join(module, file), join(project, file));
  }
  cpSync(join(app, "native/android/com"), join(main, "java/com"), { recursive: true });
  copyFileSync(join(module, "NixGoogleHome.kt"), join(main, "kotlin/NixGoogleHome.kt"));
  const homeConsent = '<activity android:name="com.superlooi.nsh.NixHomeConsentActivity" android:exported="false" android:theme="@android:style/Theme.Translucent.NoTitleBar" />';
  writeFileSync(join(main, "AndroidManifest.xml"), manifest.replace(packageAttribute, "").replace("</application>", `${homeConsent}\n    </application>`));
  if (manifest.includes("@mipmap/nix_launcher")) {
    cpSync(androidIcons, join(main, "res"), { recursive: true });
  } else if (manifest.includes("@mipmap/ic_launcher")) {
    const metadata = JSON.parse(readFileSync(join(app, "nsh.json"), "utf8"));
    const mipmap = join(main, "res/mipmap");
    mkdirSync(mipmap, { recursive: true });
    copyFileSync(resolve(app, metadata.icon), join(mipmap, "ic_launcher.png"));
  }
  if (existsSync(androidExtraRes)) {
    cpSync(androidExtraRes, join(main, "res"), { recursive: true });
  }
  const env = { ...process.env, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk };
  run(process.env.NIX_GRADLE ?? "gradle", ["--console=plain", "--max-workers=4", "-p", project,
    `-PnixPackage=${packageId}`, `-PnixMinSdk=${minSdk}`, `-PnixTargetSdk=${targetSdk}`,
    `-PnixVersionCode=${versionCode}`, `-PnixVersionName=${versionName}`, "assembleRelease"], { env });
  const linked = join(project, "build/outputs/apk/release", "nix-google-home-release-unsigned.apk");
  const output = join(work, "google-home.apk");
  run("python3", ["-B", join(module, "relink.py"), merged, linked, output, config.android.application,
    String(config.android.allowBackup), config.android.orientation ?? config.orientation, ...(config.android.permissions ?? [])], {
    env: { ...env, PYTHONPATH: join(app, "native/android") },
  });
  return output;
}

export function adbSelected(args) {
  const sdk = process.env.NSH_REAL_ANDROID_SDK;
  if (!sdk) throw new Error("Android device selection requires the original SDK");
  const selected = process.env.LOOI_ANDROID_DEVICE;
  if (args[0] === "devices" && selected) {
    const result = spawnSync(join(sdk,"platform-tools/adb"), args, {encoding:"utf8"});
    if (result.status === 0) process.stdout.write(result.stdout.split("\n").filter((line,index)=>index===0 || line.split(/\s+/)[0]===selected).join("\n")+"\n");
    process.stderr.write(result.stderr ?? "");
    process.exitCode = result.status ?? 1;
  } else {
    const result = spawnSync(join(sdk,"platform-tools/adb"), args, {stdio:"inherit"});
    process.exitCode = result.status ?? 1;
  }
}
