package com.superlooi.nsh;

import android.os.Bundle;
import android.service.voice.VoiceInteractionService;

/**
 * Módulo 3 — VoiceInteractionService (Assistente Padrão / ROLE_ASSISTANT no Android).
 * Permite acionar o NIX & Amber pelo botão power ou gesto de assistente do sistema.
 * Licença: GNU GPL-3.0-only.
 */
public final class NixVoiceInteractionService extends VoiceInteractionService {
    @Override public void onReady() {
        super.onReady();
    }

    @Override public void onLaunchVoiceAssistFromKeyguard() {
        Bundle args = new Bundle();
        args.putBoolean("from_keyguard", true);
        showSession(args, 0);
    }
}
