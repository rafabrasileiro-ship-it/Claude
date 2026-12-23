import React, { useLayoutEffect, useReducer, useRef } from 'react';
import { Platform, Text as NativeText, TextInput as NativeInput, type TextInputProps, type TextProps } from 'react-native';

/** Todo texto do app usa estes dois componentes no lugar dos nativos: quem calcula o aumento de letra do celular é o `fs`, em theme.ts. */
export const Text = (p: TextProps) => <NativeText allowFontScaling={false} {...p} />;
/** Sem preenchimento automático: o Android ofereceria "Salvar senha?" para o PIN da família e para as respostas em inglês. */
export const TextInput = (p: TextInputProps) => { const Field = Platform.OS === 'android' ? AndroidInput : NativeInput; return <Field allowFontScaling={false} autoComplete="off" importantForAutofill="no" {...p} />; };

/**
 * No Android, quem guarda o texto é o próprio campo. Com `value`, o React Native regrava o texto inteiro a cada tecla e, se a pessoa
 * digita rápido, o teclado perde a palavra que estava montando e a repete ("Rafael" virava "Rafrafael"). Aqui o app só escreve no
 * campo quando quer um texto diferente do que está lá: apagar depois de salvar, tirar o que não é número.
 */
function AndroidInput({ value = '', onChangeText, ...p }: TextInputProps) {
  const typed = useRef(value); const written = useRef(value); const [, check] = useReducer((n: number) => n + 1, 0);
  const write = value !== typed.current;
  useLayoutEffect(() => { if (write) typed.current = written.current = value; });
  return <NativeInput {...p} defaultValue={write ? value : written.current} value={write ? value : undefined}
    onChangeText={(t) => { typed.current = t; onChangeText?.(t); check(); }} />;
}
