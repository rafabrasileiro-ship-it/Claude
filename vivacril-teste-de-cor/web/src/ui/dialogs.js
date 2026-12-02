// Diálogos: luz natural, calibração e superfícies a pintar.
import { h } from './dom.js';
import { showModal } from './modal.js';
import { SURFACE_LABEL } from '../core/surfaces.js';

const currentMinute = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

/** Painel "Luz natural": dados ao vivo do sol/câmera, liga/desliga o efeito e simula outro horário do dia. */
export function showNaturalLightDialog(nl, onChange) {
  let timer = null;
  const toggle = h('input', { type: 'checkbox' });
  toggle.checked = nl.apply;
  const simLabel = h('div', { style: 'font-size:14px;margin-top:6px' });
  const range = h('input', { type: 'range', min: '0', max: '1439', step: '1', value: String(nl.simMinuteOfDay ?? currentMinute()) });
  const label = () => {
    const m = nl.simMinuteOfDay;
    simLabel.textContent = m === null ? 'Horário: agora' : `Horário simulado: ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  toggle.onchange = () => { nl.apply = toggle.checked; onChange(); };
  range.oninput = () => { nl.simMinuteOfDay = Number(range.value); label(); onChange(); };
  label();

  const dlg = showModal({
    title: 'Luz natural',
    body: nl.details(nl.snapshot()),
    content: h('div', {}, h('label', { class: 'toggle' }, toggle, 'Aplicar luz natural na cor simulada'), simLabel, range),
    actions: [
      { label: 'Voltar para agora', keepOpen: true, onClick: () => { nl.simMinuteOfDay = null; range.value = String(currentMinute()); label(); onChange(); } },
      { label: 'Fechar', primary: true },
    ],
    onClose: () => clearInterval(timer),
  });
  timer = setInterval(() => dlg.setBody(nl.details(nl.snapshot())), 500);
}

export function showCalibrationDialog({ calibrated, onStart, onClear }) {
  showModal({
    title: 'Calibrar luz',
    body: 'Segure uma folha A4 branca encostada na parede, com a luz do cômodo ligada, e toque no centro da folha. '
      + 'Isso ajusta a cor da luz e a intensidade para a tinta ficar integrada ao ambiente.',
    actions: [
      { label: 'Cancelar' },
      ...(calibrated ? [{ label: 'Remover calibração', onClick: onClear }] : []),
      { label: calibrated ? 'Calibrar de novo' : 'Calibrar com folha branca', primary: true, onClick: onStart },
    ],
  });
}

/** "O que pintar": parede, teto e/ou piso (pelo menos um). Aplica na hora. */
export function showSurfacesDialog(current, onChange) {
  const s = { ...current };
  const msg = h('div', { style: 'font-size:13px;color:#b42318;min-height:18px' });
  const row = (key) => {
    const cb = h('input', { type: 'checkbox' });
    cb.checked = !!s[key];
    cb.onchange = () => {
      s[key] = cb.checked;
      if (!s.wall && !s.floor && !s.ceiling) { s[key] = true; cb.checked = true; msg.textContent = 'Deixe pelo menos uma superfície marcada.'; return; }
      msg.textContent = '';
      onChange({ ...s });
    };
    return h('label', { class: 'toggle' }, cb, SURFACE_LABEL[key]);
  };
  showModal({
    title: 'O que pintar',
    body: 'Só as superfícies marcadas recebem a cor. Móveis, espelhos, quadros, portas, janelas, cortinas e pessoas ficam sempre sem tinta. '
      + 'Se algum objeto ainda ficar pintado, use "Excluir objeto".',
    content: h('div', {}, row('wall'), row('ceiling'), row('floor'), msg),
    actions: [{ label: 'Fechar', primary: true }],
  });
}

export const CALIBRATION_HINT = 'Calibrar luz: segure uma folha A4 branca encostada na parede e toque no centro da folha.';
