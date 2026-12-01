// ImageData -> JPEG (com EXIF) e montagem Antes | Depois.
import { injectExif } from './exif.js';
import { SOFTWARE } from '../config.js';

export function imageDataToCanvas(img) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d').putImageData(img, 0, 0);
  return c;
}

export function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.95) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob falhou'))), type, quality));
}

/** @param src ImageData | HTMLCanvasElement */
export async function encodeJpeg(src, description) {
  const canvas = src instanceof ImageData ? imageDataToCanvas(src) : src;
  const blob = await canvasToBlob(canvas);
  if (!description) return blob;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return new Blob([injectExif(bytes, { description, software: SOFTWARE, comment: description })], { type: 'image/jpeg' });
}

/** Montagem Antes | Depois com selo discreto da cor (faixa neutra na base). */
export function beforeAfterCanvas(original, painted, label) {
  const h = Math.min(original.height, 1280);
  const sc = h / original.height;
  const w = Math.round(original.width * sc);
  const band = Math.max(56, Math.round(h * 0.075));
  const c = document.createElement('canvas');
  c.width = w * 2; c.height = h + band;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imageDataToCanvas(original), 0, 0, w, h);
  ctx.drawImage(imageDataToCanvas(painted), w, 0, w, h);
  ctx.fillStyle = '#18181B';
  ctx.fillRect(0, h, w * 2, band);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  const fs = Math.round(band * 0.42);
  ctx.font = `700 ${fs}px sans-serif`;
  const y = h + band / 2;
  ctx.textAlign = 'left';
  ctx.fillText('ANTES', band * 0.3, y);
  ctx.fillText('DEPOIS  •  ' + label, w + band * 0.3, y);
  ctx.font = `400 ${fs}px sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('Vivacril Teste de Cor', w * 2 - band * 0.3, y);
  return c;
}
