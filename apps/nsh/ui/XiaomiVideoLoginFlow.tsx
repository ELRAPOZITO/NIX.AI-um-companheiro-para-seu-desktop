import { localized, t } from "../i18n";
import { effect, Image, signal, Text, View, Scroll } from "nsh";
import { Button, Input } from "nsh/base";
import type { createAppStore } from "../store";
import { ActionIcon } from "./HomeIcons";
import { MijiaBrandIcon } from "./brand-icons";
import { LoadingIndicator, SelectField } from "./Controls";

const regionOptions = (): Array<{ value: string; title: string }> => [
  { value: "cn", title: localized("中国大陆", "Mainland China", "China continental") },
  { value: "us", title: localized("United States", "United States", "Estados Unidos") },
  { value: "de", title: localized("Europe (Germany)", "Europe (Germany)", "Europa (Alemanha)") },
  { value: "sg", title: localized("Singapore", "Singapore", "Singapura") },
  { value: "ru", title: localized("Russia", "Russia", "Rússia") },
  { value: "i2", title: localized("India", "India", "Índia") },
];

export function XiaomiVideoLoginFlow(props: {
  store: ReturnType<typeof createAppStore>;
}) {
  const loginState = () => props.store.xiaomiVideoLogin();
  const step = () => loginState().step;

  const accountInput = signal(loginState().account || "");
  const passwordInput = signal("");
  const showPassword = signal(false);
  const regionValue = signal(loginState().region || "cn");

  const captchaInput = signal("");
  const twoFactorInput = signal("");

  const maskedAccount = () => {
    const raw = accountInput().trim() || loginState().account;
    if (!raw) return "";
    if (raw.includes("*")) return raw;
    if (raw.length >= 7) {
      return raw.slice(0, 3) + "****" + raw.slice(-4);
    }
    return raw;
  };

  let lastAttempt = -1;
  effect(() => {
    if (loginState().attempt === lastAttempt) return;
    lastAttempt = loginState().attempt;
    accountInput.set(loginState().account);
    regionValue.set(loginState().region);
    passwordInput.set("");
    captchaInput.set("");
    twoFactorInput.set("");
  });

  effect(() => {
    if (props.store.xiaomiVideoAuth().authorized) {
      passwordInput.set("");
      captchaInput.set("");
      twoFactorInput.set("");
    }
  });
  effect(() => {
    if (loginState().captchaImage) captchaInput.set("");
  });

  const handleCredentialsSubmit = () => {
    props.store.submitVideoCredentials({
      account: accountInput(),
      password: passwordInput(),
      region: regionValue(),
    });
  };

  const handleCaptchaSubmit = () => {
    props.store.submitVideoCaptcha(captchaInput());
  };

  const handleTwoFactorSubmit = () => {
    props.store.submitVideoTwoFactor(twoFactorInput());
  };

  return (
    <View class="flex-1 bg-background gap-3" style={{ minHeight: 0 }}>
      {/* Top Action Bar Card */}
      <View class="min-h-12 rounded-2xl border border-border px-3.5 py-1.5 flex-row items-center justify-between bg-card">
        <Button
          testID="video-login-back"
          onPress={() => props.store.cancelXiaomiVideoLogin()}
          class="flex-row items-center gap-1.5 min-h-10 px-3 rounded-xl border border-border bg-muted active:opacity-75"
        >
          <ActionIcon name="back" size={14} tone="foreground" />
          <Text class="text-foreground text-xs font-semibold">{t("back")}</Text>
        </Button>

        <Text class="text-foreground text-sm font-semibold">{localized("连接米家视频", "Connect Xiaomi video", "Conectar vídeo Xiaomi")}</Text>

        <View class="w-16" />
      </View>

      {/* Main Flow Content (Split Layout: Left Intro Card / Right Form Card) */}
      <Scroll class="flex-1" contentClass="gap-3.5 pb-4">
        <View class="w-full flex-row items-stretch gap-3.5 flex-wrap">
          {/* Left Column: Brand & Instruction Card */}
          <View class="flex-1 min-w-60 rounded-3xl border border-border/70 bg-card p-4 justify-between gap-4">
            <View class="gap-3">
              <MijiaBrandIcon size={40} />

              <View class="gap-1.5">
                <If when={step() === "credentials"}>
                  <Text class="text-foreground text-base font-bold">{localized("登录米家账号", "Sign in to Xiaomi Home", "Entrar no Xiaomi Home")}</Text>
                  <Text class="text-muted-foreground text-xs leading-relaxed">
                    {localized("使用摄像头所属的米家账号登录用于连接摄像头实时画面。", "Sign in with your cameras’ Xiaomi Home account to view live video.", "Entre com a conta Xiaomi Home das câmeras para assistir ao vídeo ao vivo.")}
                  </Text>
                </If>
                <If when={step() === "captcha"}>
                  <Text class="text-foreground text-base font-bold">{localized("输入图形验证码", "Enter the code from the image", "Digite o código da imagem")}</Text>
                  <Text class="text-muted-foreground text-xs leading-relaxed">
                    {localized("按图片输入验证码。", "Type the characters shown in the image.", "Digite os caracteres da imagem.")}
                  </Text>
                </If>
                <If when={step() === "two_factor"}>
                  <Text class="text-foreground text-base font-bold">{localized("验证你的账号", "Verify your account", "Verifique sua conta")}</Text>
                  <Text class="text-muted-foreground text-xs leading-relaxed">
                    {loginState().destination ? localized(`验证码已发送至 ${loginState().destination}。`, `Code sent to ${loginState().destination}.`, `Código enviado para ${loginState().destination}.`) : localized("验证码已发送，请查看绑定的手机或邮箱。", "Check your phone or email for the verification code.", "Confira o código no celular ou e-mail cadastrado.")}
                  </Text>
                </If>
                <If when={step() === "continuing"}>
                  <Text class="text-foreground text-base font-bold">{localized("完成账号连接", "Connect your account", "Conectar sua conta")}</Text>
                  <Text class="text-muted-foreground text-xs leading-relaxed">{localized("正在读取米家摄像头。", "Loading Xiaomi cameras.", "Carregando câmeras Xiaomi.")}</Text>
                </If>
              </View>
            </View>

            {/* Region selector for Step 1 */}
            <If when={step() === "credentials"}>
              <View class="flex-row items-center justify-between border-t border-border pt-3 gap-2">
                <Text class="text-foreground text-xs font-medium">{localized("地区", "Region", "Região")}</Text>
                <View class="w-36">
                  <SelectField
                    compact={true}
                    accessibilityLabel={localized("地区", "Region", "Região")}
                    items={regionOptions()}
                    value={regionValue()}
                    onChange={(val) => regionValue.set(val)}
                  />
                </View>
              </View>
            </If>
          </View>

          {/* Right Column: Form Card */}
          <View class="flex-1 min-w-72 rounded-3xl border border-border/70 bg-card p-4 gap-3">
            {/* Step 1: Account & Password */}
            <If when={step() === "credentials"}>
              <View class="gap-1.5">
                <Text class="text-muted-foreground text-xs font-medium">{localized("米家账号", "Xiaomi Home account", "Conta Xiaomi Home")}</Text>
                <Input
                  testID="video-login-account-input"
                  value={accountInput()}
                  onChange={(e) => accountInput.set(e.value)}
                  placeholder={localized("手机号 / 邮箱 / 小米 ID", "Phone / email / Xiaomi ID", "Celular / e-mail / ID Xiaomi")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  class="h-10 rounded-xl border border-border bg-muted px-3.5 text-foreground text-xs placeholder:text-muted-foreground focus:border-ring"
                />
              </View>

              <View class="gap-1.5">
                <Text class="text-muted-foreground text-xs font-medium">{localized("密码", "Password", "Senha")}</Text>
                <View class="relative w-full">
                  <Input
                    testID="video-login-password-input"
                    value={passwordInput()}
                    onChange={(e) => passwordInput.set(e.value)}
                    masked={!showPassword()}
                    placeholder={localized("请输入密码", "Enter your password", "Digite sua senha")}
                    autoCapitalize="none"
                    autoCorrect={false}
                    class="h-10 w-full rounded-xl border border-border bg-muted pl-3.5 pr-11 text-foreground text-xs placeholder:text-muted-foreground focus:border-ring"
                  />
                  <Button
                    testID="video-login-toggle-password"
                    accessibilityLabel={localized("显示密码", "Show password", "Mostrar senha")}
                    onPress={() => showPassword.update((v) => !v)}
                    hitSlop={8}
                    class="absolute right-1.5 top-1.5 h-7 w-7 items-center justify-center rounded-lg active:opacity-75"
                  >
                    <ActionIcon
                      name={showPassword() ? "eye_off" : "eye"}
                      size={15}
                      tone="muted"
                    />
                  </Button>
                </View>
              </View>

              <Button
                testID="video-login-submit-credentials"
                disabled={loginState().busy}
                onPress={() => handleCredentialsSubmit()}
                class="min-h-10 w-full rounded-xl bg-primary items-center justify-center active:opacity-80 mt-1"
              >
                <Text class="text-primary-foreground text-xs font-semibold">{loginState().busy ? localized("正在登录…", "Signing in…", "Entrando…") : localized("登录", "Sign in", "Entrar")}</Text>
              </Button>
            </If>

            {/* Step 2: Graphic Captcha */}
            <If when={step() === "captcha"}>
              <View class="py-0.5">
                <Text class="text-foreground text-xs font-semibold">
                  {maskedAccount()}
                </Text>
              </View>

              <View class="gap-1.5">
                <Text class="text-muted-foreground text-xs font-medium">{localized("验证码", "Verification code", "Código de verificação")}</Text>
                <View class="flex-row items-center gap-2">
                  <Input
                    testID="video-login-captcha-input"
                    value={captchaInput()}
                    onChange={(e) => captchaInput.set(e.value)}
                    placeholder={localized("输入图片中的字符", "Enter characters from the image", "Digite os caracteres da imagem")}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    class="flex-1 h-10 rounded-xl border border-border bg-muted px-3 text-foreground text-xs placeholder:text-muted-foreground focus:border-ring"
                  />
                  <Image
                    testID="video-login-captcha-image"
                    src={loginState().captchaImage}
                    class="h-10 w-28 rounded-xl"
                  />
                  <Button
                    testID="video-login-refresh-captcha"
                disabled={loginState().busy}
                    accessibilityLabel={localized("换一张验证码", "Get a new image", "Gerar outra imagem")}
                    onPress={() => props.store.refreshVideoCaptcha()}
                    class="h-10 px-2.5 rounded-xl border border-border bg-muted flex-row items-center gap-1 active:opacity-75"
                  >
                    <ActionIcon name="refresh" size={13} tone="muted" />
                    <Text class="text-foreground text-xs font-medium">{localized("换一张", "New image", "Outra imagem")}</Text>
                  </Button>
                </View>
              </View>

              <Button
                testID="video-login-submit-captcha"
                disabled={loginState().busy}
                onPress={() => handleCaptchaSubmit()}
                class="min-h-10 w-full rounded-xl bg-primary items-center justify-center active:opacity-80 mt-1"
              >
                <Text class="text-primary-foreground text-xs font-semibold">{loginState().busy ? localized("正在验证…", "Verifying…", "Verificando…") : localized("继续", "Continue", "Continuar")}</Text>
              </Button>
            </If>

            {/* Step 3: Two Factor (SMS / Email) */}
            <If when={step() === "two_factor"}>
              <View class="gap-1.5">
                <Text class="text-muted-foreground text-xs font-medium">{localized("验证码", "Verification code", "Código de verificação")}</Text>
                <Input
                  testID="video-login-2fa-input"
                  value={twoFactorInput()}
                  onChange={(e) => twoFactorInput.set(e.value)}
                  placeholder={localized("输入验证码", "Enter verification code", "Digite o código")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  class="h-10 rounded-xl border border-border bg-muted px-3.5 text-foreground text-xs placeholder:text-muted-foreground focus:border-ring"
                />
              </View>

              <View class="flex-row items-center justify-start pt-0.5">
                <If
                  when={loginState().smsCountdown > 0}
                  else={
                    <Button
                      testID="video-login-resend-sms"
                disabled={loginState().busy}
                      onPress={() => props.store.sendVideoSms()}
                      class="py-1 active:opacity-75"
                    >
                      <Text class="text-verified text-xs font-semibold">{localized("重新发送", "Resend", "Reenviar")}</Text>
                    </Button>
                  }
                >
                  <Text class="text-muted-foreground text-xs">
                    {localized("重新发送", "Resend", "Reenviar")} ({loginState().smsCountdown} s)
                  </Text>
                </If>
              </View>

              <Button
                testID="video-login-submit-2fa"
                disabled={loginState().busy}
                onPress={() => handleTwoFactorSubmit()}
                class="min-h-10 w-full rounded-xl bg-primary items-center justify-center active:opacity-80 mt-1"
              >
                <Text class="text-primary-foreground text-xs font-semibold">{loginState().busy ? localized("正在验证…", "Verifying…", "Verificando…") : localized("继续", "Continue", "Continuar")}</Text>
              </Button>
            </If>
            <If when={loginState().busy}>
              <LoadingIndicator label={localized("正在连接小米账号", "Connecting Xiaomi account", "Conectando a conta Xiaomi")} />
            </If>
            <If when={Boolean(loginState().error)}>
              <Text testID="video-login-error" class="text-destructive text-xs font-medium">{loginState().error}</Text>
              <If when={loginState().canResume}>
              <Button
                testID="video-login-retry"
                disabled={loginState().busy}
                onPress={() => props.store.resumeVideoLogin()}
                class="min-h-10 px-3 rounded-xl border border-border bg-muted items-center justify-center active:opacity-75"
              >
                <Text class="text-foreground text-xs font-semibold">{localized("重试当前步骤", "Retry this step", "Tentar novamente")}</Text>
              </Button>
              </If>
            </If>
          </View>
        </View>
      </Scroll>
    </View>
  );
}
