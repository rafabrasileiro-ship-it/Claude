import type { Reminder } from './reminder';

/** No navegador não há lembretes: o app aceita a escolha, mas nada é marcado. */
export const allowReminders = async (): Promise<boolean> => true;
export const syncReminders = async (_list: Reminder[]): Promise<void> => {};
