package com.superlooi.nsh;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;

/**
 * Sessão invocada ao pressionar o botão power / gesto de assistente do sistema.
 * Abre o NIX & Amber imediatamente pronto para escuta local (100% offline-first).
 * Licença: GNU GPL-3.0-only.
 */
public final class NixVoiceInteractionSession extends VoiceInteractionSession {
    public NixVoiceInteractionSession(Context context) {
        super(context);
    }

    @Override public void onShow(Bundle args, int showFlags) {
        super.onShow(args, showFlags);
        Context ctx = getContext();
        Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            launch.putExtra(NixWakeWordService.EXTRA_WAKE_KEYWORD, "Assistente");
            launch.putExtra(NixWakeWordService.EXTRA_WAKE_CHARACTER, "amber");
            try {
                ctx.startActivity(launch);
            } catch (Exception ignored) { }
        }
        hide();
    }
}
