package ar.finanzlock.app;

import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Desde Android 17 una app necesita el permiso de red local para hablar con otro equipo del wifi
 * (acá, FinanzLock en la PC). En versiones anteriores no hace falta pedirlo.
 */
@CapacitorPlugin(
    name = "RedLocal",
    permissions = { @Permission(alias = "redLocal", strings = { "android.permission.ACCESS_LOCAL_NETWORK" }) }
)
public class RedLocalPlugin extends Plugin {

    private static final int ANDROID_17 = 37;

    private boolean concedido() {
        return Build.VERSION.SDK_INT < ANDROID_17 || getPermissionState("redLocal") == PermissionState.GRANTED;
    }

    private void responder(PluginCall call) {
        JSObject r = new JSObject();
        r.put("concedido", concedido());
        call.resolve(r);
    }

    /** Dice si hay permiso, sin preguntarle nada a la persona. */
    @PluginMethod
    public void estado(PluginCall call) {
        responder(call);
    }

    /** Si falta el permiso, Android se lo pregunta a la persona. */
    @PluginMethod
    public void pedir(PluginCall call) {
        if (concedido()) responder(call);
        else requestPermissionForAlias("redLocal", call, "alResponder");
    }

    @PermissionCallback
    private void alResponder(PluginCall call) {
        responder(call);
    }
}
