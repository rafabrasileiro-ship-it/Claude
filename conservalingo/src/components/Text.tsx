import React from 'react';
import { Text as NativeText, TextInput as NativeInput, type TextInputProps, type TextProps } from 'react-native';

/** Todo texto do app usa estes dois componentes no lugar dos nativos: quem calcula o aumento de letra do celular é o `fs`, em theme.ts. */
export const Text = (p: TextProps) => <NativeText allowFontScaling={false} {...p} />;
/** Sem preenchimento automático: o Android ofereceria "Salvar senha?" para o PIN da família e para as respostas em inglês. */
export const TextInput = (p: TextInputProps) => <NativeInput allowFontScaling={false} autoComplete="off" importantForAutofill="no" {...p} />;
