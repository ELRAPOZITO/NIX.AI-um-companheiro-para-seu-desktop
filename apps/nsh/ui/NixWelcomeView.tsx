import { computed, effect, Keyboard, lifecycle, reduceMotion, safeAreaInsets, Scroll, signal, Text, View, windowSize } from "nsh";
import firebase from "../generated/firebase-config";
import { localized } from "../i18n";
import { nixFaceEyeDiameter, nixOpeningDuration, sampleNixOpening } from "../nix-eye-style";
import { nixProfileFrom, type NixProfile, type NixProfileField } from "../nix-profile";
import { cloudNixProfile, signInWithGoogle, type FirebaseSession } from "../runtime/google-backup";
import type { createAppStore } from "../store";
import { ActionButton, LoadingIndicator, SwitchRow, TextField } from "./Controls";
import { GoogleCredential } from "./NixGoogleAccountSettings";

const questions: ReadonlyArray<{ key: NixProfileField; label: () => string }> = [
  { key: "name", label: () => localized("你叫什么名字？", "What should I call you?", "Como você se chama?") },
  { key: "gender", label: () => localized("你的性别是什么？", "What is your gender?", "Qual é o seu gênero?") },
  { key: "fruit", label: () => localized("你最喜欢什么水果？", "What is your favorite fruit?", "Qual é a sua fruta favorita?") },
  { key: "game", label: () => localized("你最喜欢什么游戏？", "What is your favorite game?", "Qual é seu videogame favorito?") },
  { key: "hobby", label: () => localized("你最喜欢什么爱好？", "What is your favorite hobby?", "Qual é seu passatempo favorito?") },
  { key: "age", label: () => localized("你几岁了？", "How old are you?", "Quantos anos você tem?") },
];

export function NixWelcomeView(props: {
  store: ReturnType<typeof createAppStore>;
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
  let currentBlend = 0;
  const frame = computed(() => sampleNixOpening(reduceMotion() ? nixOpeningDuration : elapsed()));
  const link = () => step() >= questions.length;
  const question = () => questions[step()];
  const portrait = () => windowSize().height >= windowSize().width;
  const wide = () => !portrait() && windowSize().width >= 530;
  const insets = safeAreaInsets();
  const eye = () => nixFaceEyeDiameter(windowSize().width - insets().left - insets().right);
  const available = () => (windowSize().width - insets().left - insets().right - 28) / (wide() ? 2 : 1);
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
    if (reduceMotion() || lifecycle() !== "active") return;
    const began = Date.now();
    const timer = setInterval(() => {
      const time = Date.now() - began;
      elapsed.set(time);
      if (time >= nixOpeningDuration) clearInterval(timer);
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
    if (!question() || reduceMotion()) { reaction.set(0); return; }
    const began = Date.now();
    const timer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - began) / 670);
      reaction.set(Math.sin(progress * Math.PI));
      if (progress === 1) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  });
  effect(() => {
    props.onCaption(!muted() && lifecycle() === "active" ? headline() + " " + subtitle() : "");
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
    error.set("");
    step.update(value => value + 1);
  };
  const complete = async (account?: FirebaseSession) => {
    if (busy() || finishing()) return;
    busy.set(true);
    error.set("");
    const answers = nixProfileFrom(details());
    let profile: NixProfile = answers;
    try {
      if (account && firebase) {
        profile = await cloudNixProfile(firebase, account, Object.keys(answers).length ? answers : undefined) ?? answers;
        store.setGoogleSession(account);
      }
      finishing.set(true);
      if (!reduceMotion()) await new Promise(resolve => setTimeout(resolve, 640));
      await store.finishNixWelcome(profile, useInGemini(), account?.uid);
    } catch (failure) {
      error.set(failure instanceof Error ? failure.message : String(failure));
      finishing.set(false);
    } finally {
      busy.set(false);
    }
  };
  const openGoogle = () => {
    if (!firebase || busy() || choosing()) return;
    const current = store.googleSession();
    if (current) void complete(current);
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
      error.set(String(failure));
    } finally {
      busy.set(false);
    }
  };

  return (
    <View testID="nix-first-access" class="flex-1 bg-stage-bg"
      style={{ paddingTop: insets().top + 8, paddingBottom: insets().bottom + 8, paddingLeft: insets().left + 10, paddingRight: insets().right + 10 }}>
      <View class="flex-row items-center justify-between px-1">
        <View class="rounded-full bg-manager-glass px-4 py-2">
          <Text class="text-foreground text-lg font-semibold">NIX.AI</Text>
        </View>
        <ActionButton compact={true} label={muted()
          ? localized("播放语音", "Listen to NIX", "Ouvir NIX")
          : localized("静音", "Mute voice", "Silenciar voz")} onPress={() => muted.set(!muted())} />
      </View>
      <Scroll class="flex-1" contentClass="grow justify-center py-3">
        <View class={wide() ? "flex-row items-center gap-3" : "items-center gap-3"}>
          <View class={wide() ? "flex-1 min-w-0 items-center justify-center" : "w-full items-center justify-center"}
            style={{ minHeight: wide() ? 165 : Math.min(270, Math.max(153, windowSize().height * .34)) }}>
            <View class="flex-row items-center justify-center"
              style={{ gap: mix(eye() * Math.max(.44, frame().spacing * .78), 9), opacity: frame().opacity }}>
              <Each of={[0, 1]} key={value => value}>{index => {
                const profile = () => index() === 0;
                const width = () => mix(eye(), Math.min(profile() ? 143 : 215, available() * (profile() ? .42 : .51)));
                const height = () => mix(eye(), profile() ? 104 : 55);
                const eyeDrift = () => reaction() * (step() % 2 === 0 ? -5 : 4) * (profile() ? 1 : .68);
                return (
                  <View class="items-center justify-center overflow-hidden" style={{
                    width: width(), height: height(), borderRadius: mix(eye() / 2, profile() ? 19 : 27),
                    backgroundColor: "rgb(" + [224, 209, 180].map((color, i) => Math.round(mix(color, [255, 250, 245][i]))).join(",") + ")",
                    transform: [{ translateY: eyeDrift() }, { scale: frame().scale }, { scaleY: 1 - frame().blink * .83 }],
                  }}>
                    <If when={link() && !finishing() && blend() >= .85}>
                      <If when={profile()} else={
                        <If when={firebase !== null}>
                          <ActionButton compact={true} kind="primary" testID="nix-welcome-google"
                            label={localized("Google 登录", "Google sign-in", "Entrar com Google")}
                            disabled={choosing() || busy()} onPress={openGoogle} />
                        </If>
                      }>
                        <Text style={{ color: "#433251", fontSize: 12 }}>{localized("我的资料", "My profile", "Meu perfil")}</Text>
                        <Text style={{ color: "#2c223a", fontSize: 17, numberOfLines: 1 }}>{details().name?.trim() || "NIX.AI"}</Text>
                      </If>
                    </If>
                  </View>
                );
              }}</Each>
            </View>
          </View>
          <View class={wide() ? "flex-1 min-w-0 gap-2.5 rounded-3xl border border-manager-line bg-manager-glass p-3" : "w-full gap-2.5 rounded-3xl border border-manager-line bg-manager-glass p-3"}
            style={{ maxWidth: wide() ? 440 : 570 }}>
            <If when={Boolean(question())}>
              <Text class="text-muted-foreground text-xs">{step() + 1} / {questions.length}</Text>
            </If>
            <Text role="header" class="text-foreground text-xl font-semibold">{headline()}</Text>
            <Text class="text-muted-foreground text-sm">{subtitle()}</Text>
            <If when={link() && !finishing()}>
              <SwitchRow icon="sparkle" label={localized("在 Gemini 中使用喜好", "Use preferences in Gemini", "Usar preferências no Gemini")}
                description={localized("共享名字和兴趣以定制语音对话。", "Share your name and interests to personalize voice conversations.", "Usa nome e interesses para personalizar conversas por voz.")}
                checked={useInGemini()} disabled={busy() || choosing()} onChange={value => useInGemini.set(value)} />
            </If>
            <If when={Boolean(question())}>
              <TextField label={localized("你的回答", "Your answer", "Sua resposta")}
                testID="nix-welcome-answer" compact={true} value={details()[question()!.key] ?? ""}
                maxLength={question()?.key === "age" ? 3 : 48}
                onChange={text => details.update(value => ({ ...value, [question()!.key]: text }))}
                onSubmit={() => next()} />
            </If>
            <If when={error()}><Text role="alert" class="text-destructive text-sm">{error()}</Text></If>
            <If when={choosing() || busy()}>
              <LoadingIndicator inline={true} label={localized("请稍候…", "Please wait…", "Aguarde…")} />
            </If>
            <If when={!finishing()}>
              <View class="flex-row flex-wrap gap-2">
                <If when={step() >= 0}>
                  <ActionButton compact={true} label={localized("返回", "Back", "Voltar")} disabled={busy() || choosing()}
                    onPress={() => { Keyboard.dismiss(); error.set(""); step.update(value => value - 1); }} />
                </If>
                <If when={Boolean(question())}>
                  <ActionButton compact={true} label={localized("跳过", "Skip", "Pular")} onPress={() => next(true)} />
                </If>
                <If when={!link()} else={
                  <ActionButton compact={true} label={localized("仅在此设备上继续", "Continue on this device", "Continuar neste aparelho")}
                    disabled={busy() || choosing()} onPress={() => void complete()} />
                }>
                  <ActionButton compact={true} kind="primary" testID="nix-welcome-next"
                    label={step() < 0 ? localized("开始", "Let's start", "Vamos começar") : localized("继续", "Continue", "Continuar")}
                    onPress={() => next()} />
                </If>
              </View>
            </If>
          </View>
        </View>
      </Scroll>
      <If when={choosing() && firebase}>
        <GoogleCredential clientId={firebase?.webClientId ?? ""} style={{ width: 1, height: 1, opacity: 0 }}
          onResult={result => {
            if (!choosing()) return;
            choosing.set(false);
            if (result.token) void enterGoogle(result.token);
            else if (result.error !== "cancelled") {
              error.set(result.error === "unsupported"
                ? localized("此版本的 Google 登录需要 Android 14。", "Google sign-in needs Android 14 in this version.", "O login com Google precisa do Android 14 nesta versão.")
                : localized("无法打开 Google 登录。", "Google sign-in was unavailable.", "Não foi possível entrar com Google."));
            }
          }} />
      </If>
    </View>
  );
}
