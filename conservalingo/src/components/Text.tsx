import React from 'react';
import { Text as NativeText, TextInput as NativeInput, type TextInputProps, type TextProps } from 'react-native';

/**
 * As letras do app já nascem 30% maiores que o padrão. Se o celular também usa letra grande, o aumento dele vale até 15%:
 * daí em diante, em telas de 6 polegadas, palavras se partiam e rótulos ficavam cortados.
 * Todo texto do app usa estes dois componentes no lugar dos nativos. Onde o espaço é fixo (botões, abas, rótulos da trilha),
 * passe `{...FIXED}`: ali a letra fica no tamanho do app.
 */
export const MAX_ZOOM = 1.15;
export const FIXED = { maxFontSizeMultiplier: 1 } as const;
export const Text = (p: TextProps) => <NativeText maxFontSizeMultiplier={MAX_ZOOM} {...p} />;
export const TextInput = (p: TextInputProps) => <NativeInput maxFontSizeMultiplier={MAX_ZOOM} {...p} />;
