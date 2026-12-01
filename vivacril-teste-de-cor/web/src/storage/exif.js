// Escritor/leitor mínimo de EXIF para JPEG: grava a linha/cor da tinta (ImageDescription, UserComment, Software),
// como o app nativo faz com ExifInterface. Puro (Uint8Array), testável em Node.

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8');

function u16(v) { return [v & 255, (v >> 8) & 255]; }
function u32(v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255]; }

/** ImageDescription/Software são ASCII no padrão EXIF: remove acentos e troca travessões; o texto fiel vai no UserComment. */
export function toAscii(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/gu, '?');
}

function ascii(s) { const b = enc.encode(s); const o = new Uint8Array(b.length + 1); o.set(b); return o; }   // + NUL

/** UserComment: 8 bytes de prefixo de charset + texto UTF-16 (little-endian, igual ao cabeçalho TIFF "II"). */
function userComment(s) {
  const out = new Uint8Array(8 + s.length * 2);
  out.set([0x55, 0x4e, 0x49, 0x43, 0x4f, 0x44, 0x45, 0x00]);   // "UNICODE\0"
  for (let i = 0; i < s.length; i++) { out[8 + i * 2] = s.charCodeAt(i) & 255; out[9 + i * 2] = s.charCodeAt(i) >> 8; }
  return out;
}

/** Monta o segmento APP1 (Exif) completo, com marcador e tamanho. */
export function buildExifSegment({ description, software, comment }) {
  const entries0 = [];                       // IFD0, em ordem crescente de tag
  const data = [];                           // área de dados fora das entradas
  let dataOffset;                            // preenchido depois

  const desc = description ? ascii(toAscii(description)) : null;
  const soft = software ? ascii(toAscii(software)) : null;
  const cmt = comment ? userComment(comment) : null;

  const ifd0Count = (desc ? 1 : 0) + (soft ? 1 : 0) + (cmt ? 1 : 0);
  const ifd0Size = 2 + ifd0Count * 12 + 4;
  const exifIfdSize = cmt ? 2 + 12 + 4 : 0;
  dataOffset = 8 + ifd0Size + exifIfdSize;

  const place = (bytes) => {                 // devolve o offset (relativo ao início do TIFF) do bloco colocado
    const off = dataOffset + data.reduce((n, b) => n + b.length + (b.length % 2), 0);
    data.push(bytes);
    return off;
  };
  const entry = (tag, type, count, valueOrOffset, inlineBytes) => {
    const e = [...u16(tag), ...u16(type), ...u32(count)];
    if (inlineBytes) { e.push(...inlineBytes); while (e.length < 12) e.push(0); } else e.push(...u32(valueOrOffset));
    return e;
  };
  const strEntry = (tag, bytes) => (bytes.length <= 4
    ? entry(tag, 2, bytes.length, 0, Array.from(bytes))
    : entry(tag, 2, bytes.length, place(bytes)));

  if (desc) entries0.push(strEntry(0x010e, desc));
  if (soft) entries0.push(strEntry(0x0131, soft));
  let exifIfd = null;
  if (cmt) {
    const exifIfdOffset = 8 + ifd0Size;
    entries0.push(entry(0x8769, 4, 1, exifIfdOffset));
    const e = cmt.length <= 4 ? entry(0x9286, 7, cmt.length, 0, Array.from(cmt)) : entry(0x9286, 7, cmt.length, place(cmt));
    exifIfd = [...u16(1), ...e, ...u32(0)];
  }

  const tiff = [0x49, 0x49, 0x2a, 0x00, ...u32(8), ...u16(ifd0Count)];
  for (const e of entries0) tiff.push(...e);
  tiff.push(...u32(0));
  if (exifIfd) tiff.push(...exifIfd);
  for (const b of data) { tiff.push(...b); if (b.length % 2) tiff.push(0); }

  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];          // "Exif\0\0" + TIFF
  const len = payload.length + 2;
  if (len > 0xffff) throw new Error('EXIF grande demais');
  const seg = new Uint8Array(2 + 2 + payload.length);
  seg.set([0xff, 0xe1, len >> 8, len & 255]);
  seg.set(payload, 4);
  return seg;
}

/** Insere o EXIF logo após o SOI (substituindo um APP1 Exif já existente). */
export function injectExif(jpeg, fields) {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('não é um JPEG');
  const seg = buildExifSegment(fields);
  // remove APP1 Exif anterior, se houver
  let pos = 2;
  const keep = [];
  while (pos + 4 <= jpeg.length && jpeg[pos] === 0xff) {
    const marker = jpeg[pos + 1];
    if (marker === 0xda) break;                                         // início dos dados
    const len = (jpeg[pos + 2] << 8) | jpeg[pos + 3];
    const isExif = marker === 0xe1 && jpeg[pos + 4] === 0x45 && jpeg[pos + 5] === 0x78 && jpeg[pos + 6] === 0x69 && jpeg[pos + 7] === 0x66;
    if (!isExif) keep.push([pos, pos + 2 + len]);
    pos += 2 + len;
  }
  const out = new Uint8Array(2 + seg.length + keep.reduce((n, [a, b]) => n + b - a, 0) + (jpeg.length - pos));
  let o = 0;
  out.set([0xff, 0xd8], o); o += 2;
  out.set(seg, o); o += seg.length;
  for (const [a, b] of keep) { out.set(jpeg.subarray(a, b), o); o += b - a; }
  out.set(jpeg.subarray(pos), o);
  return out;
}

/** Leitor mínimo (testes): devolve {description, software, comment} ou null. */
export function readExif(jpeg) {
  let pos = 2;
  while (pos + 4 <= jpeg.length && jpeg[pos] === 0xff) {
    const marker = jpeg[pos + 1];
    const len = (jpeg[pos + 2] << 8) | jpeg[pos + 3];
    if (marker === 0xe1 && jpeg[pos + 4] === 0x45 && jpeg[pos + 5] === 0x78) {
      const t = pos + 10;                                                // início do TIFF
      const v = new DataView(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength);
      const le = jpeg[t] === 0x49;
      const r16 = (o) => v.getUint16(o, le), r32 = (o) => v.getUint32(o, le);
      const out = {};
      const readIfd = (off) => {
        const n = r16(t + off);
        for (let i = 0; i < n; i++) {
          const e = t + off + 2 + i * 12;
          const tag = r16(e), type = r16(e + 2), count = r32(e + 4);
          const size = type === 4 ? 4 : count;
          const at = size <= 4 ? e + 8 : t + r32(e + 8);
          if (tag === 0x010e) out.description = dec.decode(jpeg.subarray(at, at + count - 1));
          else if (tag === 0x0131) out.software = dec.decode(jpeg.subarray(at, at + count - 1));
          else if (tag === 0x8769) readIfd(r32(e + 8));
          else if (tag === 0x9286) {
            let s = '';
            for (let k = 8; k + 1 < count; k += 2) s += String.fromCharCode(jpeg[at + k] | (jpeg[at + k + 1] << 8));
            out.comment = s;
          }
        }
      };
      readIfd(r32(t + 4));
      return out;
    }
    if (marker === 0xda) break;
    pos += 2 + len;
  }
  return null;
}
