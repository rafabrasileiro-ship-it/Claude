package com.rafa.metalracing;

import android.content.Context;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;

/**
 * Pacote de dados: um segundo APK, sem código, com o que quase nunca muda (cenários, objetos, efeitos e músicas;
 * módulo dados/). Um arquivo que exista nos assets do próprio jogo vale no lugar do que está no pacote.
 */
final class Dados {
    static final String PACOTE = "com.rafa.metalracing.dados";
    /** ESTRANHO: assinado com outra chave, ou seja, não veio junto com este jogo. */
    static final int OK = 0, FALTA = 1, ANTIGO = 2, ESTRANHO = 3;

    private static volatile AssetManager jogo, pacote;

    /** Procura o pacote e o abre; devolve OK ou o que há de errado. */
    @SuppressWarnings("deprecation")
    static int abre(Context c) {
        PackageManager pm = c.getPackageManager();
        try {
            int versao = pm.getPackageInfo(PACOTE, 0).versionCode;
            if (pm.checkSignatures(c.getPackageName(), PACOTE) != PackageManager.SIGNATURE_MATCH) return ESTRANHO;
            if (versao < BuildConfig.DADOS_VERSAO) return ANTIGO;
            pacote = c.createPackageContext(PACOTE, 0).getAssets();
        } catch (PackageManager.NameNotFoundException e) { return FALTA; }
        jogo = c.getApplicationContext().getAssets();
        return OK;
    }

    static InputStream arquivo(String nome) throws IOException {
        try { return jogo.open(nome, AssetManager.ACCESS_STREAMING); }
        catch (FileNotFoundException e) { return pacote.open(nome, AssetManager.ACCESS_STREAMING); }
    }

    /** Para o tocador de música (o arquivo precisa estar sem compressão no APK, como os .ogg ficam). */
    static AssetFileDescriptor descritor(String nome) throws IOException {
        try { return jogo.openFd(nome); }
        catch (FileNotFoundException e) { return pacote.openFd(nome); }
    }
}
