// Revisão pós-foto: o quadro original, a máscara e os parâmetros ficam congelados na GPU; o usuário troca de
// cor/linha (seletor compartilhado), arrasta a cortina Antes/Depois, corrige a máscara com o pincel e
// exporta/solicita orçamento. Nada aqui tira uma nova foto: tudo sai do MESMO quadro.
import { $, show, say } from './dom.js';
import { SURFACE_LABEL } from '../core/surfaces.js';
import { CompareMode, viewToFrame } from '../core/geometry.js';
import { encodeJpeg, beforeAfterCanvas, canvasToBlob } from '../storage/image.js';
import { saveToGallery, shareImage, sendWhatsApp, sendEmail, isNative } from '../storage/saver.js';
import { showModal } from './modal.js';
import { stamp, safeName, quoteMessage, ALBUM } from '../config.js';

const RADII = [0.012, 0.026, 0.05];
const SIZE_NAMES = ['Pincel P', 'Pincel M', 'Pincel G'];

export class ReviewScreen {
  constructor({ renderer, getMasks, gestures, getPaint, getPaints, getSurfaces, onMaskChange, onClose }) {
    this.renderer = renderer; this.getMasks = getMasks; this.gestures = gestures; this.getPaint = getPaint; this.getSurfaces = getSurfaces; this.onClose = onClose;
    this.getPaints = getPaints; this.onMaskChange = onMaskChange;
    this.original = null;
    this.stamp = '';
    this.brushOn = false; this.restore = false; this.sizeIdx = 1;
    this.busy = false;

    $('btnBack').onclick = () => this.close();
    $('btnBrush').onclick = () => this._toggleBrush();
    $('btnErase').onclick = () => this._setRestore(false);
    $('btnRestore').onclick = () => this._setRestore(true);
    $('btnBrushSize').onclick = () => { this.sizeIdx = (this.sizeIdx + 1) % 3; $('btnBrushSize').textContent = SIZE_NAMES[this.sizeIdx]; };
    $('btnSave').onclick = () => this._saveMenu();
    $('btnWhatsApp').onclick = () => this._guard(() => this._sendQuote('whatsapp'));
  }

  get active() { return this.original !== null; }

  /** @param original ImageData do quadro congelado */
  enter(original) {
    this.original = original;
    this.stamp = stamp();
    this.brushOn = false; this.gestures.brushActive = false; show($('brushRow'), false);
    setOn($('btnBrush'), false);
    this.renderer.compareMode = CompareMode.CURTAIN;
    this.gestures.setCurtainVisible(true); this.gestures.holdToCompare = false;
    this.gestures.splitX = 0.5; this.renderer.splitX = 0.5;
    show($('liveBar'), false); show($('sunInfo'), false); show($('liveActions'), false);
    show($('reviewBar'), true); show($('reviewActions'), true);
    this.gestures.zoomActive = true;
    this.renderer.invalidate();
  }

  close() {
    if (!this.original) return;
    this.brushOn = false; this.gestures.brushActive = false;
    this.gestures.zoomActive = false;
    show($('reviewBar'), false); show($('reviewActions'), false);
    show($('liveBar'), true); show($('liveActions'), true);
    this.onClose();                                  // ainda com a foto: é aqui que o teste é guardado
    this.original = null;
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
    this.onMaskChange();
  }

  // ---- exportar ----
  /** Salvar e enviar num lugar só: a barra da revisão fica com o essencial. */
  _saveMenu() {
    const act = (id, label, detail, fn) => ({ id, label, detail, onClick: () => this._guard(fn) });
    showModal({
      title: 'Salvar ou enviar',
      list: [
        act('btnSaveMontage', 'Antes e depois', 'As duas imagens lado a lado, com o nome da cor', () => this._saveMontage()),
        act('btnSaveColor', 'Só a foto pintada', 'No tamanho original', () => this._saveNewColor()),
        act('btnShare', 'Enviar para outro aplicativo', 'Família, pintor, arquiteto', () => this._sendQuote('share')),
        act('btnEmail', 'E-mail para a Vivacril', 'Pedido de orçamento com a imagem', () => this._sendQuote('email')),
      ],
      actions: [{ label: 'Fechar' }],
    });
  }

  _describe() {
    const list = this._distinct();
    if (list.length > 1) return 'Vivacril – ' + list.map((e) => `${SURFACE_LABEL[e.surface]}: ${e.product.name}, ${e.color.name} (${e.color.hex}, LRV ${e.color.lrv}%)`).join('; ');
    const p = this.getPaint();
    return p ? `Vivacril – ${p.product.name} – ${p.color.name} (${p.color.hex}, LRV ${p.color.lrv}%)` : 'Vivacril Teste de Cor';
  }
  _colorName() { const p = this.getPaint(); return p ? safeName(p.color.name) : 'cor'; }
  /** As superfícies, se tiverem tintas diferentes; senão, lista vazia (vale a cor atual). */
  _distinct() {
    const list = this.getPaints();
    return new Set(list.map((e) => e.product.id + e.color.name)).size > 1 ? list : [];
  }
  _label() {
    const list = this._distinct();
    if (list.length) return list.map((e) => `${SURFACE_LABEL[e.surface]}: ${e.color.name}`).join('  •  ');
    const p = this.getPaint();
    return p ? `${p.color.name} – ${p.product.shortName}` : '';
  }

  async _guard(fn) {
    if (this.busy || !this.original) return;
    this.busy = true;
    try { await fn(); }
    catch (e) { if (!(e && e.name === 'AbortError')) say('Não foi possível concluir: ' + ((e && e.message) || e)); }
    finally { this.busy = false; }
  }

  async autoSave(original, painted) {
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
      items: this.getPaints().map((e) => ({ surface: e.surface, color: e.color.name, line: e.product.name, url: e.product.url })),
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
