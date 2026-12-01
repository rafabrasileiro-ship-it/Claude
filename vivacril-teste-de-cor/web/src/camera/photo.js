// Carrega uma foto do usuário (galeria/arquivo) como "quadro": respeita a orientação EXIF e limita o tamanho.

/** @returns {Promise<{canvas:HTMLCanvasElement, width:number, height:number}>} */
export async function loadPhoto(file, maxLongEdge = 1920) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();                       // <img> já aplica a orientação EXIF
    let w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error('imagem vazia');
    const k = Math.min(1, maxLongEdge / Math.max(w, h));
    w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    return { canvas, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}
