import { useEffect, useState } from 'react';
import { Keyboard, Platform, TextInput } from 'react-native';

/** Verdadeiro enquanto o teclado do celular está aberto (sobra pouca tela: as barras de botões ficam mais baixas). */
export function useTyping(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = Keyboard.addListener('keyboardDidShow', () => setOpen(true)); const off = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => { on.remove(); off.remove(); };
  }, []);
  return open;
}

/**
 * Sai do campo de texto antes de trocar o que está na tela. Se o campo sumir ainda em foco,
 * o Android passa o foco (e o teclado aberto) para o próximo campo que encontrar.
 */
export function leaveField(then: () => void) {
  if (Platform.OS === 'web' || !TextInput.State.currentlyFocusedInput()) return then();
  Keyboard.dismiss(); setTimeout(then, 90);
}

/**
 * Campos em que se escreve em inglês: sem corretor nem sugestões, que num teclado em português trocariam as palavras
 * (e entregariam a grafia). No Android, "visible-password" é o único tipo em que todos os teclados obedecem a isso.
 */
export const ENGLISH_INPUT = { autoCapitalize: 'none', autoCorrect: false, spellCheck: false, keyboardType: Platform.OS === 'android' ? 'visible-password' : 'default' } as const;
