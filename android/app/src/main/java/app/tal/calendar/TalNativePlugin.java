package app.tal.calendar;

import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** The few things the web part of the app cannot do by itself. */
@CapacitorPlugin(name = "TalNative")
public class TalNativePlugin extends Plugin {

    private static final String STORE = "AndroidKeyStore";
    private static final String DEVICE_KEY = "tal.device";
    private static final String BIOMETRIC_KEY = "tal.biometric";
    private static final String CIPHER = "AES/GCM/NoPadding";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    /** Kept while the print dialog is open; the system reads from it. */
    private WebView printView;

    // --- Keys. They are created inside the Android key store and cannot be read out of it. ---------------------

    private static KeyStore keyStore() throws Exception {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        return store;
    }

    private static SecretKey key(String alias, boolean create) throws Exception {
        SecretKey existing = (SecretKey) keyStore().getKey(alias, null);
        if (existing != null) return existing;
        if (!create) throw new MissingKeyException();
        KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(
            alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256);
        if (alias.equals(BIOMETRIC_KEY)) {
            // A newly enrolled fingerprint makes the key useless, and the code is asked for again.
            spec.setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(spec.build());
        return generator.generateKey();
    }

    private static final class MissingKeyException extends GeneralSecurityException {
        MissingKeyException() {
            super("Missing key");
        }
    }

    /** KEY_GONE: what was sealed will never open. KEY: the key store failed now, and may answer on the next try. */
    private static String keyError(Exception e) {
        return e instanceof MissingKeyException || e instanceof AEADBadTagException || e instanceof KeyPermanentlyInvalidatedException
            ? "KEY_GONE" : "KEY";
    }

    private static byte[] bytes(PluginCall call, String name) {
        return Base64.decode(call.getString(name, ""), Base64.NO_WRAP);
    }

    private static String text(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.NO_WRAP);
    }

    private static String sealWith(Cipher cipher, byte[] plain) throws GeneralSecurityException {
        byte[] sealed = cipher.doFinal(plain);
        return text(ByteBuffer.allocate(IV_BYTES + sealed.length).put(cipher.getIV()).put(sealed).array());
    }

    private static Cipher opening(SecretKey key, byte[] sealed) throws GeneralSecurityException {
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, sealed, 0, IV_BYTES));
        return cipher;
    }

    private static JSObject result(String name, Object value) {
        JSObject out = new JSObject();
        out.put(name, value);
        return out;
    }

    @PluginMethod
    public void deviceSeal(PluginCall call) {
        try {
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.ENCRYPT_MODE, key(DEVICE_KEY, true));
            call.resolve(result("sealed", sealWith(cipher, bytes(call, "plain"))));
        } catch (Exception e) {
            call.reject("The device key failed", "KEY", e);
        }
    }

    @PluginMethod
    public void deviceOpen(PluginCall call) {
        try {
            byte[] sealed = bytes(call, "sealed");
            Cipher cipher = opening(key(DEVICE_KEY, false), sealed);
            call.resolve(result("plain", text(cipher.doFinal(sealed, IV_BYTES, sealed.length - IV_BYTES))));
        } catch (Exception e) {
            call.reject("The device key failed", keyError(e), e);
        }
    }

    @PluginMethod
    public void destroyKeys(PluginCall call) {
        try {
            KeyStore store = keyStore();
            store.deleteEntry(DEVICE_KEY);
            store.deleteEntry(BIOMETRIC_KEY);
            call.resolve();
        } catch (Exception e) {
            call.reject("The keys were not deleted", "KEY", e);
        }
    }

    // --- The saved file. A missing file is an answer; anything else that goes wrong is an error. ---------------------

    /** The same folder as `Directory.Data`, where the earlier versions kept it. */
    private VaultFiles files() {
        return new VaultFiles(getContext().getFilesDir());
    }

    @PluginMethod
    public void readFile(PluginCall call) {
        try {
            String text = files().read(call.getString("name", ""));
            JSObject out = result("exists", text != null);
            if (text != null) out.put("text", text);
            call.resolve(out);
        } catch (IOException | RuntimeException e) {
            call.reject("The file was not read", "FILE", e);
        }
    }

    @PluginMethod
    public void writeFile(PluginCall call) {
        String text = call.getString("text");
        if (text == null) {
            call.reject("Nothing to write", "FILE");
            return;
        }
        try {
            files().write(call.getString("name", ""), text);
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("The file was not written", "FILE", e);
        }
    }

    @PluginMethod
    public void moveFile(PluginCall call) {
        try {
            files().move(call.getString("from", ""), call.getString("to", ""));
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("The file was not moved", "FILE", e);
        }
    }

    @PluginMethod
    public void deleteFile(PluginCall call) {
        try {
            files().delete(call.getString("name", ""));
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("The file was not deleted", "FILE", e);
        }
    }

    // --- Fingerprint or face --------------------------------------------------------------------------------------

    @PluginMethod
    public void biometricAvailable(PluginCall call) {
        boolean available = false;
        if (Build.VERSION.SDK_INT >= 30) {
            BiometricManager manager = getContext().getSystemService(BiometricManager.class);
            available = manager != null
                && manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
        }
        call.resolve(result("available", available));
    }

    private interface WithCipher {
        void use(Cipher cipher) throws Exception;
    }

    private void askBiometric(PluginCall call, Cipher cipher, WithCipher then) {
        if (Build.VERSION.SDK_INT < 30) {
            call.reject("Not available", "UNAVAILABLE");
            return;
        }
        Context context = getContext();
        String cancel = call.getString("cancel", context.getString(android.R.string.cancel));
        BiometricPrompt prompt = new BiometricPrompt.Builder(context)
            .setTitle(call.getString("prompt", context.getString(R.string.app_name)))
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .setNegativeButton(cancel, context.getMainExecutor(), (dialog, which) -> call.reject("Cancelled", "CANCELLED"))
            .build();
        prompt.authenticate(new BiometricPrompt.CryptoObject(cipher), new CancellationSignal(), context.getMainExecutor(),
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    try {
                        then.use(result.getCryptoObject().getCipher());
                    } catch (Exception e) {
                        call.reject("The biometric key failed", "KEY", e);
                    }
                }

                @Override
                public void onAuthenticationError(int code, CharSequence message) {
                    call.reject(String.valueOf(message), "CANCELLED");
                }
            });
    }

    @PluginMethod
    public void biometricSeal(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                // A fresh key each time, in case an earlier one was invalidated.
                keyStore().deleteEntry(BIOMETRIC_KEY);
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.ENCRYPT_MODE, key(BIOMETRIC_KEY, true));
                byte[] plain = bytes(call, "plain");
                askBiometric(call, cipher, (ready) -> call.resolve(result("sealed", sealWith(ready, plain))));
            } catch (Exception e) {
                call.reject("The biometric key failed", "KEY", e);
            }
        });
    }

    @PluginMethod
    public void biometricOpen(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                byte[] sealed = bytes(call, "sealed");
                Cipher cipher = opening(key(BIOMETRIC_KEY, false), sealed);
                askBiometric(call, cipher, (ready) ->
                    call.resolve(result("plain", text(ready.doFinal(sealed, IV_BYTES, sealed.length - IV_BYTES)))));
            } catch (Exception e) {
                call.reject("The biometric key failed", "KEY", e);
            }
        });
    }

    // --- Privacy on the screen ---------------------------------------------------------------------------------------

    @PluginMethod
    public void setSecureScreen(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            call.resolve();
        });
    }

    private ComponentName launcher(boolean neutral) {
        return new ComponentName(getContext(), MainActivity.class.getPackage().getName() + (neutral ? ".LauncherNeutral" : ".LauncherTal"));
    }

    private void enable(ComponentName name, boolean on) {
        getContext().getPackageManager().setComponentEnabledSetting(name,
            on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP);
    }

    @PluginMethod
    public void setNeutralIcon(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        // The new one first, so that the app is never without an icon.
        enable(launcher(on), true);
        enable(launcher(!on), false);
        call.resolve();
    }

    @PluginMethod
    public void neutralIcon(PluginCall call) {
        int state = getContext().getPackageManager().getComponentEnabledSetting(launcher(true));
        call.resolve(result("on", state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED));
    }

    // --- Print and mail ------------------------------------------------------------------------------------------------

    @PluginMethod
    public void print(PluginCall call) {
        String title = call.getString("title", "");
        String html = call.getString("html", "");
        getActivity().runOnUiThread(() -> {
            printView = new WebView(getActivity());
            printView.getSettings().setJavaScriptEnabled(false);
            printView.getSettings().setBlockNetworkLoads(true);
            printView.setWebViewClient(new WebViewClient() {
                private boolean started;

                @Override
                public void onPageFinished(WebView view, String url) {
                    if (started) return;
                    started = true;
                    PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                    manager.print(title, view.createPrintDocumentAdapter(title), new PrintAttributes.Builder().build());
                    call.resolve();
                }
            });
            printView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        });
    }

    /** Opens the mail app with the message filled in. The user sends it there, or does not. */
    @PluginMethod
    public void composeMail(PluginCall call) {
        Uri address = Uri.parse("mailto:" + Uri.encode(call.getString("to", ""), "@")
            + "?subject=" + Uri.encode(call.getString("subject", "")) + "&body=" + Uri.encode(call.getString("body", "")));
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_SENDTO, address));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No mail app", "NO_MAIL_APP");
        }
    }
}
