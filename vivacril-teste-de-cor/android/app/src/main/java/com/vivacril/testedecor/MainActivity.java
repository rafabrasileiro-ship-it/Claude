package com.vivacril.testedecor;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GalleryPlugin.class);   // plugin local: salvar na galeria e enviar orçamento (WhatsApp/e-mail)
        super.onCreate(savedInstanceState);
    }
}
