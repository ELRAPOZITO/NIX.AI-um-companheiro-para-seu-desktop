use nsh_core::{Points, geometry::{size}, platform::Locale};
use nsh_engine::EngineConfig;
use nsh_testing::{Headless, MemoryStorage, compile_tsx};
use std::{path::Path, sync::Arc, time::Duration};

fn open_app(
    data_dir: &Path,
    storage: Arc<MemoryStorage>,
    locale: &str,
) -> Result<Headless, String> {
    let sets = vec![nsh_base::registry(), nsh_app_nsh::registry()];
    let bundle = compile_tsx(Path::new(env!("CARGO_MANIFEST_DIR")).join("App.tsx"), &sets)?;
    let mut config = EngineConfig::new(bundle.with_app_id(Some("com.superlooi.app-ui-test")));
    config.ui_sets = sets;
    config.data_dir = Some(data_dir.to_owned());
    config.storage = Some(storage);
    config.environment.locale = Locale::parse(locale).ok_or("Invalid test locale")?;
    let mut app = Headless::start(config).map_err(|error| error.to_string())?;
    app.wait_until("app ready", Duration::from_secs(10), |screen| {
        screen.enabled("connection-settings") == Ok(true)
    })?;
    Ok(app)
}

fn open_face_actions(app: &mut Headless) -> Result<(), String> {
    app.press("connection-settings")?;
    app.press("nix-settings-category-interactions")?;
    app.press("nix-open-face-actions")?;
    app.wait_for("nix-face-dock")?;
    Ok(())
}

#[test]
fn face_and_management_spaces_work_with_private_app_storage() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let mut app = open_app(data.path(), MemoryStorage::new([]), "zh-CN")?;
    app.wait_for("nix-face-brand")?;
    assert!(!app.shows("nix-face-dock"));
    assert!(!app.shows("LIVE 对话"));
    app.long_press("connection-settings")?;
    app.wait_for("nix-face-dock")?;
    app.long_press("connection-settings")?;
    app.wait_for_gone("nix-face-dock", Duration::from_secs(5))?;

    app.press("connection-settings")?;
    app.wait_for("settings-open-search")?;
    app.press("nav-connections")?;
    app.press("nav-models")?;
    for label in [
        "OpenAI / ChatGPT",
        "Claude",
        "Google Gemini",
        "设置",
    ] {
        app.wait_for(label)?;
    }
    app.wait_for("连接成功后加载可用模型")?;
    for hidden in ["gpt-5.4", "外观: 自动", "EN", "brand-kimi", "brand-zai", "brand-custom"] {
        assert!(!app.shows(hidden), "unexpected model-page text: {hidden}");
    }
    app.press("brand-anthropic")?;
    app.wait_for("text:https://api.anthropic.com/v1 · Anthropic Messages")?;
    app.wait_for("model-key")?;

    app.press("nav-connections")?;
    app.press("nav-voice")?;
    app.wait_for("语音服务")?;
    app.wait_for("音色")?;
    app.wait_for("试听")?;
    for hidden in [
        "当前状态",
        "待机监听唤醒词（本地离线 KWS）",
        "待机（未占用麦克风）",
        "试听后留在当前页",
    ] {
        assert!(!app.shows(hidden), "unexpected voice-page text: {hidden}");
    }
    app.scroll("voice-configuration", Points(320.0))?;
    app.press("wake-toggle")?;
    app.wait_for("Hey LOOI 自动唤醒")?;

    assert!(!app.shows("底座"), "the desk app exposes a dock tab");

    app.press("nav-connections")?;
    app.press("nav-home")?;
    app.wait_for("我的设备")?;
    app.wait_for("服务绑定")?;
    app.wait_for("尚未开启家居设备源")?;
    app.press("home-empty-enable-sim")?;
    app.wait_for("大厅")?;
    app.wait_for("大厅监控")?;
    app.wait_for("扫地机器人")?;
    app.wait_for("基站待命 · 电量 100% · 上次 16㎡")?;
    app.wait_for("电饭煲")?;
    app.wait_for("大厅空调")?;
    // Open Camera dedicated full page and return
    app.press("id:home-card-simulation:sim_hall_camera")?;
    app.wait_for("画面与存储设置")?;
    app.wait_for("夜视模式")?;
    app.press("home-detail-back")?;
    // Open Robot Vacuum dedicated full page and return
    app.press("id:home-card-simulation:sim_robot_vacuum")?;
    app.wait_for("耗材寿命与维护")?;
    app.wait_for("拖地水量档位")?;
    app.press("home-detail-back")?;
    // Open Rice Cooker dedicated full page and return
    app.press("id:home-card-simulation:sim_rice_cooker")?;
    app.wait_for("工序阶段进度")?;
    app.wait_for("快煮饭")?;
    app.press("home-detail-back")?;
    // Enter per-room layout editing mode and test edge-resize + swap controls
    app.press("id:home-room-edit-大厅")?;
    app.wait_for("完成布局")?;
    assert!(!app.shows("2x2"));
    app.press("id:home-resize-right-simulation:sim_hall_ac")?;
    assert!(!app.shows("1x1"));
    app.press("id:home-card-simulation:sim_hall_camera")?;
    app.press("id:home-card-simulation:sim_hall_ac")?;
    assert!(!app.shows("home-detail-back"));
    app.press("id:home-room-edit-大厅")?;
    app.press("home-tab-services")?;
    app.wait_for("米家直连")?;
    app.press("home-service-tab-direct_miot")?;
    app.press("home-miot-region")?;
    app.press("新加坡")?;
    app.wait_for("新加坡")?;
    app.press("nav-companion")?;
    app.press("nav-tasks")?;
    app.wait_for("任务记录")?;
    app.press("nav-companion")?;
    app.press("nav-plugins")?;
    for label in [
        "让 LOOI 连接更多能力",
        "全部",
        "开发工具",
        "Codex",
        "代码编写、任务委派与云端执行",
    ] {
        app.wait_for(label)?;
    }
    app.type_text("plugin-search", "no-such-plugin")?;
    app.wait_for("未找到匹配的插件")?;
    app.press("plugin-search-clear")?;
    app.wait_for("Codex")?;
    app.press("plugin-category-productivity")?;
    app.wait_for("Codex")?;
    app.press("plugin-codex")?;
    for label in [
        "插件列表",
        "账号连接",
        "ChatGPT 账号",
        "可用能力",
        "任务委派",
        "云端任务",
        "云端默认设置",
        "环境名称或 ID",
        "分支",
        "执行详情",
    ] {
        app.wait_for(label)?;
    }
    assert!(!app.shows("back-btn"));
    app.press("plugin-back-to-list")?;
    app.wait_for("让 LOOI 连接更多能力")?;
    app.press("plugin-codex")?;
    app.wait_for("账号连接")?;
    app.press("nav-companion")?;
    app.press("nav-plugins")?;
    app.wait_for("账号连接")?;
    app.back()?;
    app.wait_for("让 LOOI 连接更多能力")?;
    app.press("nix-settings-start")?;
    app.wait_for("设置")?;
    app.press("nix-settings-category-appearance")?;
    app.press("appearance-mode")?;
    app.press("浅色")?;
    app.wait_for("当前生效：浅色")?;
    app.press("appearance-mode")?;
    app.press("深色")?;
    app.wait_for("当前生效：深色")?;
    app.press("appearance-mode")?;
    app.press("系统")?;
    app.wait_for("当前生效：浅色")?;
    app.press("nav-companion")?;
    app.press("back-to-face")?;
    open_face_actions(&mut app)?;
    app.press("compose")?;
    app.wait_for("nix-chat-models")?;
    app.press("nix-chat-close")?;
    app.wait_for("nix-face-brand")?;
    assert!(!app.shows("compose"));
    Ok(())
}

#[test]
fn nix_chat_routes_to_models_and_closes_in_landscape() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let mut app = open_app(data.path(), MemoryStorage::new([]), "pt-BR")?;
    app.set_viewport(size(Points(844.0), Points(390.0)))?;
    open_face_actions(&mut app)?;
    app.press("compose")?;
    app.wait_for("nix-chat")?;
    app.press("nix-chat-close")?;
    app.wait_for_gone("nix-chat", Duration::from_secs(5))?;
    open_face_actions(&mut app)?;
    app.press("compose")?;
    app.press("nix-chat-models")?;
    for visible in ["brand-google", "brand-openai", "brand-anthropic"] {
        app.wait_for(visible)?;
    }
    for hidden in ["brand-kimi", "brand-minimax", "brand-xiaomi", "brand-zai", "brand-custom"] {
        assert!(!app.shows(hidden));
    }
    app.press("brand-anthropic")?;
    app.wait_for("text:https://api.anthropic.com/v1 · Anthropic Messages")?;
    app.wait_for("model-key")?;
    Ok(())
}

#[test]
fn nix_conversation_bar_is_available_in_portrait_and_landscape() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let mut app = open_app(data.path(), MemoryStorage::new([]), "pt-BR")?;
    app.set_viewport(size(Points(412.0), Points(883.0)))?;
    app.wait_for("nix-conversation-bar")?;
    app.wait_until("envio vazio desabilitado", Duration::from_secs(5), |screen| {
        screen.enabled("send-message") == Ok(false)
    })?;
    app.type_text("message-input", "Oi, NIX")?;
    app.set_viewport(size(Points(883.0), Points(412.0)))?;
    app.wait_until("rascunho disponível após girar", Duration::from_secs(5), |screen| {
        screen.enabled("send-message") == Ok(true)
    })?;
    app.press("send-message")?;
    app.wait_for("brand-google")?;
    app.press("nix-settings-back-to-face")?;
    app.wait_for("nix-conversation-bar")?;
    app.wait_until("rascunho mantido ao voltar de Modelos", Duration::from_secs(5), |screen| {
        screen.enabled("send-message") == Ok(true)
    })?;
    app.press("voice-toggle")?;
    app.wait_for("voice-configuration")?;
    Ok(())
}

#[test]
fn brazilian_portuguese_and_gemini_setup() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let mut app = open_app(data.path(), MemoryStorage::new([]), "pt-BR")?;
    app.press("connection-settings")?;
    app.wait_for("settings-open-search")?;
    app.wait_for("Configurações")?;
    app.press("settings-open-search")?;
    app.type_text("settings-search", "atualização")?;
    app.press("nix-settings-category-updates")?;
    app.wait_for("Atualização do NIX")?;
    app.wait_for("nix-update-play")?;
    app.wait_for("nix-update-channel-status")?;
    app.press("nix-settings-start")?;
    app.press("nav-connections")?;
    app.wait_for("Modelos")?;
    app.press("nav-gemini")?;
    app.wait_for("Chave da API do Google AI Studio")?;
    assert_eq!(app.screen().enabled("gemini-save")?, false);
    Ok(())
}

#[test]
fn nix_agenda_saves_a_day_and_settings_offer_text_replies() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let storage = MemoryStorage::new([]);
    let mut app = open_app(data.path(), storage.clone(), "pt-BR")?;
    open_face_actions(&mut app)?;
    app.press("nix-open-agenda")?;
    app.wait_for("Escolha o dia do evento")?;
    app.press("nix-agenda-today")?;
    app.wait_for("Qual é o nome do evento?")?;
    assert!(!app.screen().enabled("nix-agenda-save")?);
    app.type_text("nix-agenda-event-name", "Consulta de teste")?;
    app.press("nix-agenda-save")?;
    app.wait_for("Evento marcado na agenda.")?;
    app.wait_for("Consulta de teste")?;
    app.press("nix-agenda-close")?;
    open_face_actions(&mut app)?;
    app.press("nix-open-agenda")?;
    app.press("nix-agenda-today")?;
    app.wait_for("Consulta de teste")?;
    app.press("nix-agenda-close")?;
    app.press("connection-settings")?;
    app.press("nix-settings-category-interactions")?;
    app.wait_for("Responder por texto")?;
    assert!(app.screen().enabled("nix-voice-text-replies")?);
    app.press("nix-voice-text-replies")?;
    app.wait_until("text replies enabled", Duration::from_secs(5), |_| {
        storage.entries().get("nix-voice-text-replies").is_some_and(|value| value == "true")
    })?;
    app.press("nix-voice-text-replies")?;
    app.wait_until("text replies disabled", Duration::from_secs(5), |_| {
        storage.entries().get("nix-voice-text-replies").is_some_and(|value| value == "false")
    })?;
    Ok(())
}

#[test]
fn nix_settings_shortcuts_and_search_survive_rotation() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let mut app = open_app(data.path(), MemoryStorage::new([]), "pt-BR")?;
    app.set_viewport(size(Points(844.0), Points(390.0)))?;
    app.press("connection-settings")?;
    app.wait_for("Acesso rápido")?;
    app.wait_for("Seu NIX")?;
    app.press("nix-settings-quick-text")?;
    app.wait_for("nix-voice-text-replies")?;

    app.set_viewport(size(Points(390.0), Points(780.0)))?;
    app.wait_for("nix-voice-text-replies")?;
    app.press("settings-open-search")?;
    app.type_text("settings-search", "preferencias")?;
    app.wait_for("Resultados da busca")?;
    app.press("nix-settings-category-account")?;
    app.wait_for("nix-settings-account-scroll")?;
    app.press("nix-settings-start")?;
    app.press("nix-settings-quick-appearance")?;
    app.wait_for("appearance-mode")?;
    app.press("nix-settings-back-to-face")?;
    app.wait_for("connection-settings")?;
    Ok(())
}

#[test]
fn language_and_appearance_preferences_survive_reopening() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let storage = MemoryStorage::new([]);
    let mut app = open_app(data.path(), storage.clone(), "en-GB")?;
    app.set_viewport(size(Points(844.0), Points(390.0)))?;
    app.wait_for("nix-face-brand")?;
    app.press("connection-settings")?;
    app.wait_for("settings-open-search")?;
    app.press("nix-settings-category-appearance")?;
    app.press("appearance-mode")?;
    app.press("Dark")?;
    app.wait_for("Active: Dark")?;
    app.press("nix-settings-start")?;
    app.press("settings-open-search")?;
    app.type_text("settings-search", "camera")?;
    app.wait_for_gone("nix-settings-category-account", Duration::from_secs(5))?;
    app.press("clear-settings-search")?;
    app.press("nix-settings-category-interactions")?;
    app.wait_for("nix-personality-select")?;
    app.back()?;
    app.press("nix-settings-category-account")?;
    app.wait_for("nix-settings-account-scroll")?;
    app.press("nix-settings-start")?;
    app.press("nix-settings-category-advanced")?;
    app.wait_for("task-approval-select")?;
    app.press("nix-settings-start")?;
    app.press("nix-settings-category-appearance")?;
    app.wait_for("Active: Dark")?;
    app.press("nix-look-tab-text")?;
    app.press("language-select")?;
    app.press("简体中文")?;
    app.wait_for("当前生效：简体中文")?;
    app.wait_until("preferences saved", Duration::from_secs(5), |_| {
        let entries = storage.entries();
        entries.get("language-preference").map(String::as_str) == Some("zh-CN")
            && entries.get("appearance-preference").map(String::as_str) == Some("dark")
    })?;
    drop(app);

    let mut restored = open_app(data.path(), storage, "en-US")?;
    restored.wait_for("nix-face-brand")?;
    restored.press("connection-settings")?;
    restored.wait_for("settings-open-search")?;
    restored.press("nix-settings-category-appearance")?;
    restored.wait_for("当前生效：深色")?;
    restored.press("nix-look-tab-text")?;
    restored.press("language-select")?;
    restored.press("跟随系统")?;
    restored.wait_for("Appearance")?;
    restored.press("nav-connections")?;
    restored.press("nav-voice")?;
    restored.wait_for("Voice service")?;
    assert!(!restored.shows("Dock"), "the desk app exposes a dock tab");
    restored.press("nav-connections")?;
    restored.press("nav-home")?;
    restored.wait_for("My Devices")?;
    restored.press("home-tab-services")?;
    restored.wait_for("Sign in to Xiaomi Home")?;
    restored.press("nav-companion")?;
    restored.press("nav-tasks")?;
    restored.wait_for("Tasks")?;
    Ok(())
}

#[test]
fn navigation_preserves_model_draft_and_selection() -> Result<(), String> {
    for reduced in [false, true] {
        let data = tempfile::tempdir().map_err(|error| error.to_string())?;
        let mut app = open_app(data.path(), MemoryStorage::new([]), "zh-CN")?;
        app.set_viewport(size(Points(568.0), Points(320.0)))?;
        app.set_environment("reduce motion", |env| env.reduce_motion = reduced)?;
        app.press("connection-settings")?;
        app.wait_for("settings-open-search")?;
        app.press("nav-connections")?;
        app.press("nav-models")?;
        app.wait_for("brand-anthropic")?;
        app.press("brand-anthropic")?;
        app.wait_for("model-key")?;
        app.type_text("model-key", "navigation-draft")?;
        let draft = app.screen().input_text("model-key")?.unwrap().to_owned();
        for (width, height) in [(390.0, 780.0), (760.0, 390.0), (844.0, 390.0)] {
            app.set_viewport(size(Points(width), Points(height)))?;
            app.wait_for("nav-connections")?;
            app.wait_for("nav-companion")?;
            app.wait_for("model-key")?;
            assert_eq!(app.screen().input_text("model-key")?, Some(draft.as_str()));
        }
        app.press("nav-connections")?;
        app.press("nav-voice")?;
        app.wait_for("edit-voice-id")?;
        assert!(!app.shows("model-key"));
        app.press("nav-connections")?;
        app.press("nav-models")?;
        app.wait_for("model-key")?;
        assert_eq!(app.screen().input_text("model-key")?, Some(draft.as_str()));
        app.press("back-btn")?;
        app.wait_for("connections-index")?;
        app.back()?;
        app.wait_for("nix-settings-index")?;
        app.back()?;
        app.wait_for("connection-settings")?;
        assert!(!app.shows("nav-models"));
        app.press("connection-settings")?;
        app.wait_for("settings-open-search")?;
        app.press("nav-connections")?;
        app.press("nav-models")?;
        app.wait_for("model-key")?;
        assert_eq!(app.screen().input_text("model-key")?, Some(draft.as_str()));
    }
    Ok(())
}

#[test]
fn back_traverses_home_subpages_before_leaving_management() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let mut app = open_app(data.path(), MemoryStorage::new([]), "zh-CN")?;
    app.press("connection-settings")?;
    app.wait_for("settings-open-search")?;
    app.press("nav-connections")?;
    app.press("nav-home")?;
    app.wait_for("home-tab-services")?;
    app.press("home-tab-services")?;
    app.wait_for("home-service-tab-simulation")?;
    app.press("back-btn")?;
    app.wait_for("home-empty-enable-sim")?;
    app.press("home-empty-enable-sim")?;
    app.wait_for("id:home-card-simulation:sim_hall_camera")?;
    app.press("id:home-card-simulation:sim_hall_camera")?;
    app.wait_for("home-detail-back")?;
    app.back()?;
    app.wait_for("id:home-card-simulation:sim_hall_camera")?;
    assert!(!app.shows("home-detail-back"));
    app.back()?;
    app.wait_for("connections-index")?;
    app.back()?;
    app.wait_for("nix-settings-index")?;
    app.back()?;
    app.wait_for("connection-settings")?;
    app.press("connection-settings")?;
    app.wait_for("settings-open-search")?;
    app.press("nav-connections")?;
    app.press("nav-voice")?;
    app.wait_for("edit-voice-id")?;
    app.back()?;
    app.wait_for("connections-index")?;
    app.back()?;
    app.wait_for("nix-settings-index")?;
    app.back()?;
    app.wait_for("connection-settings")?;
    Ok(())
}

#[test]
fn werewolf_stage_resilience_reentry_and_controls_work_in_landscape() -> Result<(), String> {
    let data = tempfile::tempdir().map_err(|error| error.to_string())?;
    let mut app = open_app(data.path(), MemoryStorage::new([]), "zh-CN")?;
    app.set_viewport(size(Points(844.0), Points(390.0)))?;

    app.press("connection-settings")?;
    app.wait_for("settings-open-search")?;
    app.press("nav-companion")?;
    app.press("nav-plugins")?;
    app.wait_for("plugin-werewolf-judge")?;
    app.press("plugin-werewolf-judge")?;
    app.wait_for("werewolf-launch-stage-btn")?;
    app.press("werewolf-launch-stage-btn")?;
    app.wait_for("werewolf-start-dealing-btn")?;
    app.press("werewolf-start-dealing-btn")?;
    app.wait_for("werewolf-dealing-panel")?;

    // Capsule voice controls: status + mute toggle
    app.wait_for("werewolf-capsule-voice-status")?;
    app.wait_for("werewolf-mute-speech-btn")?;
    app.press("werewolf-mute-speech-btn")?;
    app.wait_for("已静音")?;
    app.wait_for("取消静音")?;

    // Deal confirmation and step_back_deal rewind
    app.press("werewolf-deal-confirm-btn")?;
    app.wait_for("werewolf-step-back-deal-btn")?;
    app.press("werewolf-step-back-deal-btn")?;
    app.wait_until("stepped back to seat 1", Duration::from_secs(3), |screen| {
        screen.shows("1号玩家")
            && screen.shows("你的身份已遮蔽")
            && screen.shows("记住了，下一位")
            && !screen.shows("上一位")
    })?;

    // Double-back exit confirmation preserves match and shows home resumable pill
    app.back()?;
    app.wait_for("再按一次返回收起舞台（对局进度已自动保存）")?;
    assert!(app.shows("记住了，下一位"));
    app.back()?;
    app.wait_for("stage-resumable-pill")?;
    assert!(!app.shows("记住了，下一位"));

    // One-tap resume restores active dealing stage
    app.press("stage-resumable-pill")?;
    app.wait_for("werewolf-dealing-panel")?;

    // Settings resumable banner and double-tap reset confirmation
    app.press("connection-settings")?;
    app.wait_for("settings-open-search")?;
    app.press("nav-companion")?;
    app.press("nav-plugins")?;
    app.wait_until("werewolf settings or plugin card", Duration::from_secs(5), |screen| {
        screen.matches("werewolf-settings-resumable-banner") == Ok(true)
            || screen.matches("plugin-werewolf-judge") == Ok(true)
    })?;
    if app.screen().matches("plugin-werewolf-judge") == Ok(true) {
        app.press("plugin-werewolf-judge")?;
    }
    app.wait_for("werewolf-settings-resumable-banner")?;
    app.wait_for("werewolf-exit-idle-btn")?;
    app.press("werewolf-exit-idle-btn")?;
    app.wait_for("再点确认结束对局")?;
    app.press("werewolf-exit-idle-btn")?;
    app.wait_for("登上首屏开局")?;
    Ok(())
}
