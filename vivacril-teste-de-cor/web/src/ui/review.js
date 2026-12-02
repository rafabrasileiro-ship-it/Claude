// Revisão pós-foto: o quadro original, a máscara e os parâmetros ficam congelados na GPU; o usuário troca de
// cor/linha (seletor compartilhado), arrasta a cortina Antes/Depois, corrige a máscara com o pincel e
// exporta/solicita orçamento. Nada aqui tira uma nova foto: tudo sai do MESMO quadro.
import { $, show, say } from './dom.js';
import { CompareMode, viewToFrame } from '../core/geometry.js';
import { encodeJpeg, beforeAfterCanvas, canvasToBlob } from '../storage/image.js';
import { saveToGallery, shareImage, sendWhatsApp, sendEmail, isNative } from '../storage/saver.js';
import { stamp, safeName, quoteMessage, ALBUM } from '../config.js';

const RADII = [0.012, 0.026, 0.05];
const SIZE_NAMES = ['Pincel P', 'Pincel M', 'Pincel G'];

export class ReviewScreen {
  constructor({ renderer, getMasks, gestures, getPaint, getSurfaces, onClose }) {
    this.renderer = renderer; this.getMasks = getMasks; this.gestures = gestures; this.getPaint = getPaint; this.getSurfaces = getSurfaces; this.onClose = onClose;
    this.original = null;
    this.stamp = '';
    this.brushOn = false; this.restore = false; this.sizeIdx = 1;
    this.busy = false;

    $('btnBack').onclick = () => this.close();
    $('btnBrush').onclick = () => this._toggleBrush();
    $('btnErase').onclick = () => this._setRestore(false);
    $('btnRestore').onclick = () => this._setRestore(true);
    $('btnBrushSize').onclick = () => { this.sizeIdx = (this.sizeIdx + 1) % 3; $('btnBrushSize').textContent = SIZE_NAMES[this.sizeIdx]; };
    $('btnSaveColor').onclick = () => this._guard(() => this._saveNewColor());
    $('btnSaveMontage').onclick = () => this._guard(() => this._saveMontage());
    $('btnWhatsApp').onclick = () => this._guard(() => this._sendQuote('whatsapp'));
    $('btnEmail').onclick = () => this._guard(() => this._sendQuote('email'));
    $('btnShare').onclick = () => this._guard(() => this._sendQuote('share'));
  }

  get active() { return this.original !== null; }

  /** @param original,painted ImageData do mesmo quadro; @param opts {autoSave:boolean} */
  enter(original, painted, { autoSave } = {}) {
    this.original = original;
    this.stamp = stamp();
    this.brushOn = false; this.gestures.brushActive = false; show($('brushRow'), false);
    setOn($('btnBrush'), false);
    this.renderer.compareMode = CompareMode.CURTAIN;
    this.gestures.setCurtainVisible(true); this.gestures.holdToCompare = false;
    this.gestures.splitX = 0.5; this.renderer.splitX = 0.5;
    show($('liveBar'), false); show($('sunInfo'), false); show($('liveActions'), false);
    show($('reviewBar'), true); show($('reviewActions'), true);
    this.renderer.invalidate();
    if (autoSave) this._autoSave(original, painted);
  }

  close() {
    this.brushOn = false; this.gestures.brushActive = false;
    this.getMasks().clearEdits();
    this.original = null;
    show($('reviewBar'), false); show($('reviewActions'), false);
    show($('liveBar'), true); show($('liveActions'), true);
    this.onClose();
  }

  // ---- pincel ----
  _toggleBrush() {
    this._setBrush(!this.brushOn);
    if (this.brushOn) { this._setRestore(false); say('Pincel: arraste sobre a foto para apagar a tinta (ex.: interruptor) ou restaurá-la.'); }
  }

  _setBrush(on) {
    this.brushOn = on;
    this.gestures.brushActive = on;
    show($('brushRow'), on);
    setOn($('btnBrush'), on);
  }

  /** Sai do pincel (a tela cheia esconde os botões do pincel; o arrasto volta a mexer na divisória). */
  leaveBrush() { if (this.brushOn) this._setBrush(false); }

  _setRestore(r) {
    this.restore = r;
    setOn($('btnErase'), !r); setOn($('btnRestore'), r);
  }

  onBrush(nx, ny) {
    const masks = this.getMasks();
    const [fx, fy] = viewToFrame(nx, ny, this.renderer.viewCrop(), this.renderer.compareMode);
    masks.brush(fx, fy, RADII[this.sizeIdx], this.restore);
    this.renderer.setMask(masks.toBytes(masks.finalMask()), masks.size);
  }

  // ---- exportar ----
  _describe() {
    const p = this.getPaint();
    return p ? `Vivacril – ${p.product.name} – ${p.color.name} (${p.color.hex}, LRV ${p.color.lrv}%)` : 'Vivacril Teste de Cor';
  }
  _colorName() { const p = this.getPaint(); return p ? safeName(p.color.name) : 'cor'; }
  _label() { const p = this.getPaint(); return p ? `${p.color.name} – ${p.product.shortName}` : ''; }

  async _guard(fn) {
    if (this.busy || !this.original) return;
    this.busy = true;
    try { await fn(); }
    catch (e) { if (!(e && e.name === 'AbortError')) say('Não foi possível concluir: ' + ((e && e.message) || e)); }
    finally { this.busy = false; }
  }

  async _autoSave(original, painted) {
    // No app (Android/iOS) as duas imagens do mesmo quadro vão direto para a galeria, como no handoff.
    if (!isNative()) return;
    try {
      const desc = this._describe();
      await saveToGallery(await encodeJpeg(original, 'Original – ' + desc), `Vivacril_${this.stamp}_ORIGINAL.jpg`);
      await saveToGallery(await encodeJpeg(painted, desc), `Vivacril_${this.stamp}_PINTADA_${this._colorName()}.jpg`);
      say(`Fotos salvas na galeria (${ALBUM})`);
    } catch (e) { say('Não foi possível salvar na galeria: ' + ((e && e.message) || e)); }
  }

  _paintedNow() {
    const p = this.renderer.capturePainted();
    if (!p) throw new Error('sem imagem');
    return p;
  }

  async _saveNewColor() {
    const blob = await encodeJpeg(this._paintedNow(), this._describe());
    const r = await saveToGallery(blob, `Vivacril_${this.stamp}_PINTADA_${this._colorName()}.jpg`);
    say(r.where === 'gallery' ? 'Nova cor salva. O original continua pareado.' : r.where === 'share' ? 'Escolha "Salvar imagem" na folha de compartilhar.' : 'Imagem baixada.');
  }

  async _montageBlob() {
    const c = beforeAfterCanvas(this.original, this._paintedNow(), this._label());
    return encodeJpeg(c, this._describe());
  }

  async _saveMontage() {
    const r = await saveToGallery(await this._montageBlob(), `Vivacril_${this.stamp}_ANTES_DEPOIS_${this._colorName()}.jpg`);
    say(r.where === 'gallery' ? 'Antes/Depois salvo na galeria.' : r.where === 'share' ? 'Escolha "Salvar imagem" na folha de compartilhar.' : 'Imagem baixada.');
  }

  async _sendQuote(kind) {
    const blob = await this._montageBlob();
    const p = this.getPaint();
    const text = quoteMessage({
      color: p ? p.color.name : '', line: p ? p.product.name : '',
      surfaces: this.getSurfaces ? this.getSurfaces() : undefined, url: p ? p.product.url : undefined,
    });
    const name = `Vivacril_${this.stamp}_ANTES_DEPOIS.jpg`;
    const subject = 'Orçamento – Vivacril Teste de Cor';
    if (kind === 'whatsapp') {
      const r = await sendWhatsApp(blob, name, text);
      if (r.needsAttach) say(r.saved
        ? 'A imagem Antes/Depois foi salva na galeria. No WhatsApp, toque no clipe (📎) e anexe a foto recém-salva.'
        : 'Abrimos a conversa com o texto. Use "Salvar Antes/Depois" e anexe a imagem pelo clipe (📎).', 12000);
    } else if (kind === 'email') await sendEmail(blob, name, text, subject);
    else await shareImage(blob, name, text, subject);
  }
}

function setOn(btn, on) { btn.classList.toggle('on', on); }

export { canvasToBlob };
