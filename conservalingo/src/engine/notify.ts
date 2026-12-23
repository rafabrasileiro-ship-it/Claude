import { Platform } from 'react-native';
import type { Reminder } from './reminder';

/** Avisos do próprio celular (sem servidor e sem internet). A biblioteca só é carregada quando o lembrete é usado. */
const lib = () => require('expo-notifications') as typeof import('expo-notifications');
const CHANNEL = 'lembrete';

/** Pede permissão para avisar. false = a pessoa não deixou (ou bloqueou antes nas configurações). */
export async function allowReminders(): Promise<boolean> {
  try {
    const N = lib();
    // No Android 13+ o pedido só aparece depois que existe um canal de avisos.
    if (Platform.OS === 'android') await N.setNotificationChannelAsync(CHANNEL, { name: 'Lembrete diário', importance: N.AndroidImportance.DEFAULT });
    const now = await N.getPermissionsAsync();
    if (now.granted) return true;
    if (!now.canAskAgain) return false;
    return (await N.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })).granted;
  } catch { return false; }
}

let job: Promise<void> = Promise.resolve();
/** Troca todos os avisos marcados pelos da lista (vazia = nenhum aviso). */
export function syncReminders(list: Reminder[]): Promise<void> {
  job = job.then(async () => {
    const N = lib();
    await N.cancelAllScheduledNotificationsAsync();
    for (const r of list) {
      await N.scheduleNotificationAsync({ content: { title: r.title, body: r.body }, trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL } });
    }
  }).catch(() => { /* sem avisos neste aparelho */ });
  return job;
}
