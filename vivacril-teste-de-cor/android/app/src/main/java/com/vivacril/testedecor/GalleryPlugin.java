package com.vivacril.testedecor;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Plugin Android do Teste de Cor:
 *  - save: grava o JPEG em Pictures/<álbum> via MediaStore (Scoped Storage, Android 10+, sem permissão de armazenamento);
 *  - send: envia a imagem + texto ao WhatsApp da Vivacril (direto na conversa, via extra "jid"), por e-mail ou pelo seletor.
 * Mesmo comportamento do app Android nativo.
 */
@CapacitorPlugin(name = "VivacrilGallery")
public class GalleryPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("data");
        String fileName = call.getString("fileName");
        String album = call.getString("album", "Vivacril Teste de Cor");
        if (data == null || fileName == null) { call.reject("Dados ausentes."); return; }
        ContentResolver resolver = getContext().getContentResolver();
        Uri uri = null;
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + album);
            values.put(MediaStore.Images.Media.IS_PENDING, 1);
            uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) { call.reject("O sistema recusou criar o arquivo na galeria."); return; }
            try (OutputStream os = resolver.openOutputStream(uri)) {
                if (os == null) throw new IOException("sem fluxo de saída");
                os.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Images.Media.IS_PENDING, 0);
            resolver.update(uri, done, null, null);
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            if (uri != null) { try { resolver.delete(uri, null, null); } catch (Exception ignored) { } }
            call.reject("Não foi possível salvar na galeria: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void send(PluginCall call) {
        String data = call.getString("data");
        String fileName = call.getString("fileName", "vivacril.jpg");
        String text = call.getString("text", "");
        String subject = call.getString("subject", "");
        String target = call.getString("target", "chooser");
        String phone = call.getString("phone", "");
        String email = call.getString("email", "");
        if (data == null) { call.reject("Dados ausentes."); return; }
        try {
            File dir = new File(getContext().getCacheDir(), "shared");
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            File file = new File(dir, fileName);
            try (FileOutputStream os = new FileOutputStream(file)) { os.write(Base64.decode(data, Base64.DEFAULT)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);

            Intent base = new Intent(Intent.ACTION_SEND);
            base.setType("image/jpeg");
            base.putExtra(Intent.EXTRA_STREAM, uri);
            base.putExtra(Intent.EXTRA_TEXT, text);
            base.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            if ("whatsapp".equals(target)) {
                Intent direct = new Intent(base);
                direct.putExtra("jid", phone + "@s.whatsapp.net");      // abre direto na conversa do número da Vivacril
                direct.setPackage("com.whatsapp");
                try { getActivity().startActivity(direct); }
                catch (ActivityNotFoundException e1) {
                    try { getActivity().startActivity(new Intent(base).setPackage("com.whatsapp.w4b")); }
                    catch (ActivityNotFoundException e2) { getActivity().startActivity(Intent.createChooser(base, "Enviar orçamento")); }
                }
            } else if ("email".equals(target)) {
                base.putExtra(Intent.EXTRA_EMAIL, new String[] { email });
                base.putExtra(Intent.EXTRA_SUBJECT, subject);
                getActivity().startActivity(Intent.createChooser(base, "Enviar por e-mail"));
            } else {
                getActivity().startActivity(Intent.createChooser(base, "Compartilhar"));
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Não foi possível enviar: " + e.getMessage(), e);
        }
    }
}
