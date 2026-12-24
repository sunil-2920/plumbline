package io.github.sunil2920.everform;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int INK = Color.rgb(0x12, 0x33, 0x3A);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PhonePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Older web views stop short of the clock and the home bar. Dark above and light below continues the app to the
        // screen's edges. Capacitor repaints this layer when the theme or rotation changes, so check it before each drawing.
        View window = getWindow().getDecorView();
        Drawable upright = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { INK, INK, Color.WHITE, Color.WHITE });
        Drawable sideways = new ColorDrawable(INK);
        window.getViewTreeObserver().addOnPreDrawListener(() -> {
            Drawable edges = window.getWidth() > window.getHeight() ? sideways : upright;
            if (window.getBackground() != edges) window.setBackground(edges);
            return true;
        });
        // The back gesture goes back a page, and leaves the app only from the first one.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView view = getBridge().getWebView();
                if (view.canGoBack()) view.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
