package com.superlooi.nsh;

import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;
import android.service.voice.VoiceInteractionSessionService;

/**
 * Fábrica de sessão do Assistente Padrão (ROLE_ASSISTANT) para o NIX & Amber.
 * Licença: GNU GPL-3.0-only.
 */
public final class NixVoiceInteractionSessionService extends VoiceInteractionSessionService {
    @Override public VoiceInteractionSession onNewSession(Bundle args) {
        return new NixVoiceInteractionSession(this);
    }
}
