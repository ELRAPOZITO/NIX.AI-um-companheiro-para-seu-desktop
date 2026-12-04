import { Canvas, computed, effect, Keyboard, keyboardFrame, lifecycle, reduceMotion, safeAreaInsets, Scroll, signal, Text, token, View, windowSize } from "nsh";
import { Button, Input } from "nsh/base";
import firebase from "../generated/firebase-config";
import { localized } from "../i18n";
import { nixCustomEyePalette, nixEyePalette, nixEyeSwatches, nixFaceEyeDiameter, nixFaceEyeGap, nixOpeningDuration, sampleNixOpening } from "../nix-eye-style";
import { nixProfileFrom, type NixProfile, type NixProfileField } from "../nix-profile";
import { cloudNixProfileWithSession, refreshGoogleSession, sanitizeGoogleDetail, signInWithGoogle, type FirebaseSession } from "../runtime/google-backup";
import type { createAppStore } from "../store";
import { LoadingIndicator, SelectField, SwitchRow } from "./Controls";
import { GoogleCredential } from "./NixGoogleAccountSettings";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { drawNixStageBackdrop, NixBrandBadge, nixStageInk, nixStageOutline, nixStagePill } from "./NixStageChrome";

const questions: ReadonlyArray<{ key: NixProfileField; label: () => string }> = [
  { key: "name", label: () => localized("你叫什么名字？", "What should I call you?", "Como você se chama?") },
  { key: "gender", label: () => localized("你的性别是什么？", "What is your gender?", "Qual é o seu gênero?") },
  { key: "fruit", label: () => localized("你最喜欢什么水果？", "What is your favorite fruit?", "Qual é a sua fruta favorita?") },
  { key: "game", label: () => localized("你最喜欢什么游戏？", "What is your favorite game?", "Qual é seu videogame favorito?") },
  { key: "hobby", label: () => localized("你最喜欢什么爱好？", "What is your favorite hobby?", "Qual é seu passatempo favorito?") },
  { key: "age", label: () => localized("你几岁了？", "How old are you?", "Quantos anos você tem?") },
];

const genders = () => [
  { value: "", title: localized("请选择", "Choose an option", "Escolha uma opção") },
  { value: "female", title: localized("女性", "Female", "Feminino") },
  { value: "male", title: localized("男性", "Male", "Masculino") },
  { value: "nonbinary", title: localized("非二元性别", "Nonbinary", "Não binário") },
  { value: "other", title: localized("其他", "Other", "Outro") },
  { value: "private", title: localized("不愿透露", "Prefer not to say", "Prefiro não informar") },
];

const welcomePalette = () => ({
  panel: token("manager-glass"),
  ink: token("foreground"),
  muted: token("muted-foreground"),
  line: token("manager-line"),
  accent: token("primary"),
  onAccent: token("primary-foreground"),
  soft: token("muted"),
});

function WelcomeAction(props: {
  label: string; onPress: () => void; palette: ReturnType<typeof welcomePalette>; primary?: boolean; disabled?: boolean;
  icon?: ActionIconName; testID?: string;
}) {
  const color = () => props.primary ? props.palette.onAccent : props.palette.ink;
  return (
    <Button testID={props.testID} disabled={props.disabled} onPress={props.onPress}
      class="min-h-11 max-w-full flex-row items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 active:opacity-75 disabled:opacity-50 focus:border-ring"
      style={{ backgroundColor: props.primary ? props.palette.accent : "transparent", borderColor: props.primary ? props.palette.accent : "transparent" }}>
      <Text class="min-w-0 shrink text-sm font-semibold" style={{ color: color() }}>{props.label}</Text>
      <If when={props.icon}><ActionIcon name={props.icon!} size={16} color={color()} /></If>
    </Button>
  );
}

export function NixWelcomeView(props: {
  store: ReturnType<typeof createAppStore>;
  cutoutInsets?: { left: number; right: number };
  onCaption: (text: string) => void;
}) {
  const store = props.store;
  const step = signal(-1);
  const details = signal<Partial<Record<NixProfileField, string>>>({});
  const muted = signal(false);
  const useInGemini = signal(false);
  const choosing = signal(false);
  const busy = signal(false);
  const finishing = signal(false);
  const error = signal("");
  const elapsed = signal(0);
  const blend = signal(0);
  const reaction = signal(0);
  const editing = signal(false);
  const landscape = signal(windowSize().width > windowSize().height);
  let previousWidth = windowSize().width;
  let elapsedSoFar = 0;
  let currentBlend = 0;
  const stagger = 115;
  const frame = (index: number) => sampleNixOpening(reduceMotion() ? nixOpeningDuration : elapsed() - index * stagger);
  const link = () => step() >= questions.length;
  const question = () => questions[step()];
  const insets = safeAreaInsets();
  const left = () => insets().left + (props.cutoutInsets?.left ?? 0);
  const right = () => insets().right + (props.cutoutInsets?.right ?? 0);
  const width = () => Math.max(0, windowSize().width - left() - right());
  const wide = () => landscape() && width() >= 530;
  const eye = () => nixFaceEyeDiameter(width());
  const available = () => Math.max(0, width() - (wide() ? 42 : 28)) / (wide() ? 2 : 1);
  const iris = computed(() => {
    const custom = store.nixLook().colors.eyes;
    const selected = store.nixEyeColor();
    return (custom ? nixCustomEyePalette(custom) : undefined) ?? (selected === "original"
      ? { core: nixEyeSwatches.original, haloCore: "rgba(224, 209, 180, 0.28)" }
      : nixEyePalette(selected));
  });
  const introReady = () => step() >= 0 || reduceMotion() || elapsed() >= 650;
  const mix = (from: number, toward: number) => from + (toward - from) * blend();
  const headline = () => finishing()
    ? localized("欢迎。", "Welcome in.", "Prazer em te conhecer!")
    : question()?.label() ?? (link()
      ? localized("关联你的个人资料？", "Link your profile?", "Vamos vincular seu perfil?")
      : localized("你好，我是 NIX。", "Hi, I'm NIX.", "Oi, eu sou o NIX."));
  const subtitle = () => finishing()
    ? localized("进入 NIX。", "Opening NIX.", "Já estamos entrando no NIX.")
    : link()
      ? localized("使用 Google 保存资料，或只保存在此设备上。", "Use Google to save your profile or keep it on this device.", "Salve seu perfil com Google ou continue só neste aparelho.")
      : step() === -1
        ? localized("我会在这里陪伴你。", "I'll be here with you. Tell me a little about yourself.", "Vou te acompanhar por aqui. Quer me contar um pouquinho sobre você?")
        : localized("这道题可以跳过。", "You can skip this question.", "Você pode pular esta pergunta.");

  effect(() => {
    const { width, height } = windowSize();
    const keyboardOpen = editing() || keyboardFrame().height > 0;
    if (!keyboardOpen) landscape.set(width > height);
    else if (width !== previousWidth) landscape.set(width > previousWidth);
    previousWidth = width;
  });

  effect(() => {
    if (reduceMotion() || lifecycle() !== "active" || elapsedSoFar >= nixOpeningDuration + stagger) return;
    const began = Date.now();
    const from = elapsedSoFar;
    const timer = setInterval(() => {
      elapsedSoFar = Math.min(nixOpeningDuration + stagger, from + Date.now() - began);
      elapsed.set(elapsedSoFar);
      if (elapsedSoFar >= nixOpeningDuration + stagger) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  });
  effect(() => {
    const target = link() && !finishing() ? 1 : 0;
    const from = currentBlend;
    if (target === from || reduceMotion()) {
      currentBlend = target;
      blend.set(target);
      return;
    }
    const began = Date.now();
    const timer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - began) / 580);
      currentBlend = from + (target - from) * progress * progress * (3 - 2 * progress);
      blend.set(currentBlend);
      if (progress === 1) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  });
  effect(() => {
    if (!question() || reduceMotion() || lifecycle() !== "active") { reaction.set(0); return; }
    const began = Date.now();
    const timer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - began) / 670);
      reaction.set(Math.sin(progress * Math.PI));
      if (progress === 1) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  });
  effect(() => {
    props.onCaption(!muted() && lifecycle() === "active" ? question()?.label() ?? "" : "");
    return () => props.onCaption("");
  });
  const next = (skip = false) => {
    const current = question();
    if (current) {
      const text = skip ? "" : details()[current.key] ?? "";
      if (current.key === "age" && text.trim() && nixProfileFrom({ age: text }).age === undefined) {
        error.set(localized("请输入有效年龄。", "Enter a valid age in years.", "Digite uma idade válida em anos."));
        return;
      }
      if (skip) details.update(value => ({ ...value, [current.key]: "" }));
    }
    Keyboard.dismiss();
    editing.set(false);
    error.set("");
    step.update(value => value + 1);
  };
  const complete = async (account?: FirebaseSession) => {
    if (busy() || finishing()) return;
    busy.set(true);
    error.set("");
    const draft = details();
    const gender = draft.gender && draft.gender !== "private" ? genders().find(item => item.value === draft.gender)?.title : undefined;
    const answers = nixProfileFrom({ ...draft, gender });
    const hasAnswers = Object.keys(answers).length > 0;
    const sharePreferences = useInGemini();
    let profile: NixProfile = answers;
    let syncError: string | undefined;
    try {
      if (account && firebase) {
        const current = await refreshGoogleSession(firebase, account);
        store.setGoogleSession(current);
        profile = { ...store.nixProfile(), ...answers };
        if (hasAnswers) store.rememberNixProfile(profile, sharePreferences);
        try {
          const { profile: synced, session: refreshed } = await cloudNixProfileWithSession(
            firebase,
            current,
            hasAnswers ? answers : undefined,
          );
          if (refreshed !== current) store.setGoogleSession(refreshed);
          store.nixProfileSyncError.set("");
          if (synced) profile = { ...profile, ...synced };
        } catch (failure) {
          syncError = sanitizeGoogleDetail(failure instanceof Error ? failure.message : "Firestore · perfil NIX [stage=firestore.profile]");
          store.nixProfileSyncError.set(syncError);
        }
      }
      finishing.set(true);
      if (!reduceMotion()) await new Promise(resolve => setTimeout(resolve, 640));
      await store.finishNixWelcome(profile, sharePreferences, account?.uid);
      if (syncError) {
        store.notify(`${localized(
          "账号已连接。资料已保存在此设备上。",
          "Account connected. Profile saved on this device.",
          "Conta conectada. Perfil salvo neste aparelho.",
        )} ${syncError}`);
      }
    } catch (failure) {
      error.set(sanitizeGoogleDetail(failure instanceof Error ? failure.message : String(failure)));
      finishing.set(false);
    } finally {
      busy.set(false);
    }
  };
  const openGoogle = () => {
    if (!firebase || busy() || choosing()) return;
    const current = store.googleSession();
    if (current?.idToken) void complete(current);
    else { error.set(""); choosing.set(true); }
  };
  const enterGoogle = async (token: string) => {
    if (!firebase || busy()) return;
    busy.set(true);
    try {
      const account = await signInWithGoogle(firebase, token);
      busy.set(false);
      await complete(account);
    } catch (failure) {
      error.set(sanitizeGoogleDetail(failure instanceof Error ? failure.message : String(failure)));
    } finally {
      busy.set(false);
    }
  };

  return (
    <View testID="nix-first-access" class="flex-1 relative overflow-hidden rounded-3xl border"
      style={{ backgroundColor: "#1a1625", borderColor: nixStageOutline }}>
      <Canvas class="absolute inset-0" style={{ pointerEvents: "none" }}
        draw={(cx, size) => drawNixStageBackdrop(cx, size, store.nixLook().colors.background, true)} />
      <View class="flex-1 min-h-0" style={{
        paddingTop: insets().top + 10, paddingBottom: insets().bottom + 8,
        paddingLeft: left() + 12, paddingRight: right() + 12,
      }}>
        <View class="shrink-0 flex-row items-center justify-between gap-2 pb-1">
          <NixBrandBadge />
          <Button testID="nix-welcome-voice" selected={muted()} onPress={() => muted.set(!muted())}
            class="min-h-11 flex-row items-center justify-center gap-1.5 rounded-full border px-3 active:opacity-75 focus:border-ring"
            style={nixStagePill}>
            <ActionIcon name="microphone" size={16} color={nixStageInk} />
            <Text class="text-sm font-semibold" style={{ color: nixStageInk }}>{muted()
              ? localized("播放语音", "Listen to NIX", "Ouvir NIX")
              : localized("静音", "Mute voice", "Silenciar voz")}</Text>
          </Button>
        </View>

        <Scroll testID="nix-welcome-scroll" class="flex-1" contentClass="grow px-0.5 py-2">
          <View class={wide() ? "grow flex-row items-center gap-3.5" : "grow items-center gap-2"}>
            <View testID="nix-welcome-eyes" class={wide() ? "flex-1 min-w-0 items-center justify-center" : "grow w-full items-center justify-center"}
              style={{ minHeight: keyboardFrame().height > 0 ? Math.max(118, eye() + 12) : wide()
                ? 220 : Math.min(322, Math.max(158, Math.min(width() * .78, windowSize().height * .46))) }}>
              <View class="flex-row items-center justify-center"
                style={{ gap: mix(nixFaceEyeGap(width()) * Math.max(.38, frame(0).spacing), 12), opacity: choosing() ? .5 : 1 }}>
                <Each of={[0, 1]} key={value => value}>{index => {
                  const profile = () => index() === 0;
                  const shapeWidth = () => mix(eye(), Math.min(profile() ? 228 : 260, available() * (profile() ? .43 : .51)));
                  const shapeHeight = () => mix(eye(), profile() ? 128 : 52);
                  const eyeDrift = () => reaction() * (step() % 2 === 0 ? -5 : 4) * (profile() ? 1 : .68);
                  const haloSize = () => eye() * 2.04;
                  const orb = () => {
                    const original = iris().core.match(/\d+/g)?.map(Number) ?? [224, 209, 180];
                    return "rgb(" + [255, 250, 245].map((channel, i) => Math.round(mix(original[i], channel))).join(",") + ")";
                  };
                  return (
                    <View class="relative items-center justify-center"
                      style={{
                        width: shapeWidth(), height: shapeHeight(), opacity: frame(index()).opacity,
                        transform: [
                          { translateY: eyeDrift() }, { scale: frame(index()).scale }, { scaleY: 1 - frame(index()).blink * .83 },
                        ],
                      }}>
                      <Canvas class="absolute" style={{
                        pointerEvents: "none", opacity: 1 - blend(), width: haloSize(), height: haloSize(),
                        left: (shapeWidth() - haloSize()) / 2, top: (shapeHeight() - haloSize()) / 2,
                      }} draw={(cx, { width: w, height: h }) => {
                        cx.clearRect(0, 0, w, h);
                        if (w < 2 || h < 2) return;
                        const halo = cx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
                        halo.addColorStop(.29, iris().haloCore);
                        halo.addColorStop(1, "rgba(0,0,0,0)");
                        cx.fillStyle = halo;
                        cx.fillRect(0, 0, w, h);
                      }} />
                      <View class="absolute inset-0 items-center justify-center overflow-hidden"
                        style={{ borderRadius: mix(eye() / 2, profile() ? 18 : 26), backgroundColor: orb() }}>
                        <If when={link() && !finishing() && blend() >= .86}>
                          <If when={profile()} else={
                            <If when={firebase !== null} else={
                              <Text class="px-1 text-center text-xs font-medium" style={{ color: "#675a73" }}>
                                {localized("Google 登录不可用", "Google sign-in unavailable", "Login Google indisponível")}
                              </Text>
                            }>
                              <Button testID="nix-welcome-google" onPress={openGoogle} disabled={choosing() || busy()}
                                class="w-full h-full min-h-11 flex-row items-center justify-center gap-1 px-2 active:opacity-75 disabled:opacity-50 focus:border-ring">
                                <ActionIcon name="person" color="#71469c" size={14} />
                                <Text class="shrink text-center text-xs font-bold" style={{ color: "#2c223a" }}>
                                  {localized("Google 登录", "Sign in with Google", "Entrar com Google")}
                                </Text>
                              </Button>
                            </If>
                          }>
                            <View class="w-full items-center gap-1 px-1.5">
                              <View class="w-9 h-9 items-center justify-center rounded-full" style={{ backgroundColor: "#f0e5fc" }}>
                                <ActionIcon name="person" color="#71469c" size={18} />
                              </View>
                              <Text class="text-xs" style={{ color: "#675a73" }}>{localized("我的资料", "My profile", "Meu perfil")}</Text>
                              <Text class="text-center text-base font-bold" style={{ color: "#2c223a", numberOfLines: 1 }}>
                                {details().name?.trim() || localized("你的资料", "Your profile", "Seu perfil")}
                              </Text>
                            </View>
                          </If>
                        </If>
                      </View>
                    </View>
                  );
                }}</Each>
              </View>
            </View>

            <If when={introReady()}>
              <View testID="nix-welcome-dialog" class={wide()
                ? "flex-1 min-w-0 gap-2.5 rounded-2xl border px-4 py-3"
                : "w-full gap-2.5 rounded-2xl border px-3.5 py-3"}
                style={{ maxWidth: wide() ? 440 : 628, backgroundColor: welcomePalette().panel, borderColor: welcomePalette().line }}>
                <If when={Boolean(question())}>
                  <View class="flex-row items-center gap-2.5">
                    <Text testID="nix-welcome-progress" class="text-xs" style={{ color: welcomePalette().muted }}>
                      {localized(`${step() + 1} / ${questions.length}`, `${step() + 1} of ${questions.length}`, `${step() + 1} de ${questions.length}`)}
                    </Text>
                    <View class="w-[76px] h-[7px] rounded-full overflow-hidden" style={{ backgroundColor: welcomePalette().soft }}>
                      <View class="h-full rounded-full" style={{ width: `${100 * (step() + 1) / questions.length}%`, backgroundColor: welcomePalette().accent }} />
                    </View>
                  </View>
                </If>
                <View class="gap-1">
                  <Text role="header" class="text-2xl font-bold" style={{ color: welcomePalette().ink }}>{headline()}</Text>
                  <Text class="text-sm" style={{ color: welcomePalette().muted }}>{subtitle()}</Text>
                </View>
                <If when={link() && !finishing()}>
                  <SwitchRow variant="flat" label={localized("在 Gemini 中使用喜好", "Use preferences in Gemini", "Usar preferências no Gemini")}
                    description={localized("共享名字和兴趣以定制语音对话。", "Share your name and interests to personalize voice conversations.", "Usa nome e interesses para personalizar conversas por voz.")}
                    checked={useInGemini()} disabled={busy() || choosing()} onChange={value => useInGemini.set(value)} />
                </If>
                <If when={Boolean(question())}>
                  <If when={question()?.key === "gender"} else={
                    <Input testID="nix-welcome-answer" accessibilityLabel={question()?.label()}
                      placeholder={localized("输入你的回答", "Type your answer", "Digite sua resposta")}
                      autoCorrect={false} keyboardType={question()?.key === "age" ? "number-pad" : "default"} maxLength={question()?.key === "age" ? 3 : 48} value={details()[question()!.key] ?? ""}
                      onFocus={() => editing.set(true)} onBlur={() => editing.set(false)}
                      onChange={event => {
                        const entry = question();
                        if (entry) details.update(value => ({ ...value, [entry.key]: event.value }));
                      }}
                      onSubmit={() => next()}
                      class="h-11 rounded-xl border px-3 text-sm placeholder:text-muted-foreground focus:border-ring"
                      style={{ backgroundColor: welcomePalette().soft, borderColor: welcomePalette().line, color: welcomePalette().ink }} />
                  }>
                    <SelectField testID="nix-welcome-gender" accessibilityLabel={question()?.label()} compact={true}
                      items={genders()} value={details().gender ?? ""} onChange={gender => details.update(value => ({ ...value, gender }))} />
                  </If>
                </If>
                <If when={error()}><Text role="alert" class="text-destructive text-sm">{error()}</Text></If>
                <If when={choosing() || busy()}>
                  <LoadingIndicator inline={true} label={localized("请稍候…", "Please wait…", "Aguarde…")} />
                </If>
                <If when={!finishing()}>
                  <View class="flex-row flex-wrap gap-2">
                    <If when={step() >= 0}>
                      <WelcomeAction testID="nix-welcome-back" palette={welcomePalette()} disabled={busy() || choosing()}
                        label={link() ? localized("检查回答", "Review answer", "Rever resposta") : localized("返回", "Back", "Voltar")}
                        onPress={() => { Keyboard.dismiss(); editing.set(false); error.set(""); step.update(value => value - 1); }} />
                    </If>
                    <If when={Boolean(question())}>
                      <WelcomeAction testID="nix-welcome-skip" palette={welcomePalette()} label={localized("跳过", "Skip", "Pular")} onPress={() => next(true)} />
                    </If>
                    <If when={!link()} else={
                      <WelcomeAction testID="nix-welcome-local" palette={welcomePalette()} disabled={busy() || choosing()}
                        label={localized("仅在此设备上继续", "Continue on this device", "Continuar neste aparelho")}
                        onPress={() => void complete()} />
                    }>
                      <WelcomeAction testID="nix-welcome-next" palette={welcomePalette()} primary={true} icon="move_right"
                        label={step() < 0 ? localized("开始", "Let's start", "Vamos começar") : localized("继续", "Continue", "Continuar")}
                        onPress={() => next()} />
                    </If>
                  </View>
                </If>
              </View>
            </If>
          </View>
        </Scroll>
      </View>
      <If when={choosing() && firebase}>
        <GoogleCredential clientId={firebase?.webClientId ?? ""} style={{ width: 1, height: 1, opacity: 0 }}
          onResult={result => {
            if (!choosing()) return;
            choosing.set(false);
            if (result.token) void enterGoogle(result.token);
            else if (result.error !== "cancelled") {
              error.set(result.error === "unsupported"
                ? localized("此版本的 Google 登录需要 Android 14。", "Google sign-in needs Android 14 in this version.", "O login com Google precisa do Android 14 nesta versão.")
                : `${localized("无法打开 Google 登录。", "Google sign-in was unavailable.", "Não foi possível entrar com Google.")}${result.error ? ` [stage=google.credential code=${sanitizeGoogleDetail(result.error)}]` : ""}`);
            }
          }} />
      </If>
    </View>
  );
}
