package com.thekannex.elterminali;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.net.Inet4Address;

/**
 * Yerel ağ yardımcıları:
 *  - getWifiInfo: telefonun bağlı olduğu ağdaki IPv4 adresi ve önek uzunluğu (tarama için)
 *  - setKeepAwake: jog ekranı açıkken ekranın kapanmasını engeller
 */
@CapacitorPlugin(name = "LocalNet")
public class LocalNetPlugin extends Plugin {

    @PluginMethod
    public void getWifiInfo(PluginCall call) {
        try {
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            Network net = cm.getActiveNetwork();
            LinkProperties lp = net == null ? null : cm.getLinkProperties(net);
            if (lp != null) {
                for (LinkAddress la : lp.getLinkAddresses()) {
                    if (la.getAddress() instanceof Inet4Address && !la.getAddress().isLoopbackAddress()) {
                        JSObject ret = new JSObject();
                        ret.put("ip", la.getAddress().getHostAddress());
                        ret.put("prefix", la.getPrefixLength());
                        call.resolve(ret);
                        return;
                    }
                }
            }
            call.reject("Wi-Fi bağlı değil");
        } catch (Exception e) {
            call.reject("Ağ bilgisi alınamadı: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    // Kısa titreşim (tuş geri bildirimi). Titreşim motoru yoksa sessizce geçer.
    @PluginMethod
    public void vibrate(PluginCall call) {
        int ms = Math.max(1, Math.min(1000, call.getInt("ms", 20)));
        try {
            Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(ms);
                }
            }
        } catch (Exception ignored) { }
        call.resolve();
    }
}
