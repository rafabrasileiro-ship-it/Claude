import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** Verdadeiro enquanto o teclado do celular está aberto (sobra pouca tela: as barras de botões ficam mais baixas). */
export function useTyping(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = Keyboard.addListener('keyboardDidShow', () => setOpen(true)); const off = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => { on.remove(); off.remove(); };
  }, []);
  return open;
}
