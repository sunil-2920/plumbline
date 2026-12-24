package io.github.sunil2920.everform;

import android.content.Intent;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/** Speech, sharing and keeping the screen on, which Android's web view does not offer to pages. */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {

    private TextToSpeech speech;
    private volatile boolean ready;
    /** Said while the voice was still starting. */
    private volatile String waiting;

    @Override
    public void load() {
        speech = new TextToSpeech(getContext(), status -> {
            if (status != TextToSpeech.SUCCESS) return;
            // The app's words are English, whatever language the phone uses.
            Locale own = Locale.getDefault();
            speech.setLanguage(own.getLanguage().equals("en") && speech.isLanguageAvailable(own) >= TextToSpeech.LANG_AVAILABLE ? own : Locale.US);
            ready = true;
            String text = waiting;
            waiting = null;
            if (text != null) speak(text);
        });
    }

    private void speak(String text) {
        speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "coach");
    }

    @PluginMethod
    public void say(PluginCall call) {
        String text = call.getString("text", "");
        if (ready) speak(text);
        else waiting = text;
        call.resolve();
    }

    @PluginMethod
    public void hush(PluginCall call) {
        waiting = null;
        if (ready) speech.stop();
        call.resolve();
    }

    @PluginMethod
    public void share(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
        getActivity().startActivity(Intent.createChooser(send, null));
        call.resolve();
    }

    @PluginMethod
    public void awake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @Override
    protected void handleOnPause() {
        if (ready) speech.stop();
    }

    @Override
    protected void handleOnDestroy() {
        if (speech != null) speech.shutdown();
    }
}
