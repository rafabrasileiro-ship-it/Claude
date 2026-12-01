// Salvar na galeria e enviar orçamento, por plataforma:
//  - Android (Capacitor): plugin próprio VivacrilGallery (MediaStore + intents de WhatsApp/e-mail)
//  - iOS (Capacitor): @capacitor-community/media (Fotos) + Share; WhatsApp abre a conversa com o texto
//  - Web/PWA: Web Share (com arquivo) ou download
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Media } from '@capacitor-community/media';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ALBUM, WHATSAPP_NUMBER, EMAIL, whatsappUrl } from '../config.js';

const Gallery = registerPlugin('VivacrilGallery');

export const platform = () => Capacitor.getPlatform();   // 'android' | 'ios' | 'web'
export const isNative = () => Capacitor.isNativePlatform();

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function download(blob, fileName) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

async function webShare(blob, fileName, text, title) {
  const file = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], text, title });
    return true;
  }
  return false;
}

/** Grava o JPEG na galeria. Retorna {where: 'gallery'|'share'|'download'}. */
export async function saveToGallery(blob, fileName) {
  const p = platform();
  if (p === 'android') {
    await Gallery.save({ data: await blobToBase64(blob), fileName, album: ALBUM });
    return { where: 'gallery' };
  }
  if (p === 'ios') {
    await Media.savePhoto({ path: 'data:image/jpeg;base64,' + await blobToBase64(blob) });
    return { where: 'gallery' };
  }
  // web: o PWA não grava direto na galeria; abre a folha de compartilhamento (iOS tem "Salvar Imagem") ou baixa.
  try { if (await webShare(blob, fileName, '', ALBUM)) return { where: 'share' }; } catch (e) { if (e && e.name === 'AbortError') return { where: 'share' }; }
  download(blob, fileName);
  return { where: 'download' };
}

async function nativeFileUri(blob, fileName) {
  const r = await Filesystem.writeFile({ path: 'compartilhar/' + fileName, data: await blobToBase64(blob), directory: Directory.Cache, recursive: true });
  return r.uri;
}

/** Compartilhamento genérico (folha de compartilhar do sistema) com a imagem e o texto. */
export async function shareImage(blob, fileName, text, subject) {
  if (isNative()) {
    await Share.share({ title: subject, text, files: [await nativeFileUri(blob, fileName)], dialogTitle: 'Compartilhar' });
    return { where: 'share' };
  }
  try { if (await webShare(blob, fileName, text, subject)) return { where: 'share' }; } catch (e) { if (e && e.name === 'AbortError') return { where: 'share' }; }
  download(blob, fileName);
  return { where: 'download' };
}

/**
 * Orçamento no WhatsApp da Vivacril.
 *  - Android: já abre a conversa do número com a imagem e o texto anexados (como no app nativo).
 *  - iOS/web: o WhatsApp não aceita imagem + contato por link; salva a imagem e abre a conversa com o texto
 *    (retorna needsAttach=true para o app orientar o usuário a anexar a foto salva).
 */
export async function sendWhatsApp(blob, fileName, text) {
  const p = platform();
  if (p === 'android') {
    await Gallery.send({ data: await blobToBase64(blob), fileName, text, target: 'whatsapp', phone: WHATSAPP_NUMBER });
    return { needsAttach: false };
  }
  let saved = false;
  try { saved = (await saveToGallery(blob, fileName)).where !== 'download'; } catch (_) { saved = false; }
  openExternal(whatsappUrl(text));
  return { needsAttach: true, saved };
}

/** E-mail para a Vivacril com a imagem anexada (folha de compartilhar / intent de e-mail). */
export async function sendEmail(blob, fileName, text, subject) {
  if (platform() === 'android') {
    await Gallery.send({ data: await blobToBase64(blob), fileName, text, subject, target: 'email', email: EMAIL });
    return { direct: true };
  }
  await shareImage(blob, fileName, text, subject);
  return { direct: false };
}

export function openExternal(url) {
  // No Capacitor, window.open vai para o navegador/app externo (iOS: UIApplication.open; Android: ACTION_VIEW).
  window.open(url, '_blank');
}
