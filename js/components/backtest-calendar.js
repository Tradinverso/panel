// Calendario del BACKTESTING de una estrategia (lo pinta views/backtest.js).
//
// Cada día del mes enseña sus backtests (cuántos, TP/SL/BE y el % del día) por
// la fecha del gráfico, no por cuándo se apuntaron. Un día sin backtests se
// puede marcar como «día sin trade»: ese día ya está backtesteado, pero no hubo
// operación. Así se ve qué días quedan por repasar.
//
// Los días sin trade se guardan en la config del usuario, una lista por
// estrategia: config.btSinTrade = { ZONAS: ['2026-11-03', …], NASDAQ: […] }.
// Viaja con la config en el backup y en la copia personal; no toca los
// backtests ni sus estadísticas, y no se mezcla con el «día sin operar» del
// diario del journal, que es otra cosa.

import { state } from '../state.js';
import { auth } from '../auth.js';
import { tradeCounts, pnlPct } from '../utils/calculations.js';
import { fmtPct } from '../utils/number-format-es.js';
import { MONTHS_ES, formatDateEs } from '../utils/date-helpers.js';
import { todayLocal } from '../utils/timezone.js';
import { renderTradeTable } from './trade-table.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const mesDe = {};          // estrategia → { y, m } (m de 0 a 11)
let diaSel = null;         // 'YYYY-MM-DD' abierto debajo del calendario
let diaSheet = null;       // de qué estrategia es diaSel

const pad = n => String(n).padStart(2, '0');
const isoDe = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

// Días marcados sin trade de una estrategia.
export function diasSinTrade(sheet) {
  const mapa = state.config && state.config.btSinTrade;
  const lista = mapa && Array.isArray(mapa[sheet]) ? mapa[sheet] : [];
  return new Set(lista.filter(d => typeof d === 'string' && ISO.test(d)));
}

function guardarSinTrade(sheet, dias) {
  const mapa = { ...((state.config && state.config.btSinTrade) || {}) };
  mapa[sheet] = [...dias].sort();
  state.setConfig({ btSinTrade: mapa });
}

export function calendarioBtHtml() {
  return `<div class="section-title">Calendario</div><div id="btCal" class="btcal card"></div>`;
}

// trades: los backtests de la estrategia que se ven (ya filtrados arriba).
// acciones: { onView, onEdit, onDelete, onNuevo(fecha) } para el día abierto.
export function pintarCalendarioBt(el, sheet, trades, acciones = {}) {
  if (!el) return;
  const sin = diasSinTrade(sheet);
  const porDia = new Map();
  for (const t of trades) {
    if (!t.date || !ISO.test(t.date)) continue;
    if (!porDia.has(t.date)) porDia.set(t.date, []);
    porDia.get(t.date).push(t);
  }
  if (diaSheet !== sheet) { diaSel = null; diaSheet = sheet; }

  // Mes de arranque: el del último backtest (o día sin trade); si no hay, el actual.
  if (!mesDe[sheet]) {
    const ult = [...porDia.keys(), ...sin].sort().pop();
    const base = ult || todayLocal(auth.timezone());
    mesDe[sheet] = { y: +base.slice(0, 4), m: +base.slice(5, 7) - 1 };
  }
  const { y, m } = mesDe[sheet];
  const hoy = todayLocal(auth.timezone());
  const lectura = state.soloLectura();

  // Rejilla de lunes a domingo, con los días de los meses vecinos atenuados.
  const primero = new Date(y, m, 1);
  const desplaz = (primero.getDay() + 6) % 7;
  const diasMes = new Date(y, m + 1, 0).getDate();
  const celdas = Math.ceil((desplaz + diasMes) / 7) * 7;

  let conTrades = 0, nTrades = 0, nSin = 0;
  const delMes = [];
  let html = '';
  for (let i = 0; i < celdas; i++) {
    const d = i - desplaz + 1;
    if (d < 1 || d > diasMes) { html += '<div class="cal-cell other"></div>'; continue; }
    const iso = isoDe(y, m, d);
    const lista = porDia.get(iso) || [];
    const cls = ['cal-cell'];
    let cuerpo = '';
    if (lista.length) {
      conTrades++; nTrades += lista.length; delMes.push(...lista);
      const c = tradeCounts(lista);
      const p = pnlPct(lista);
      cls.push('has-data', p > 0 ? 'profit' : p < 0 ? 'loss' : 'be');
      cuerpo = `<div class="cal-body">
        <div class="cal-pnl">${fmtPct(p, 1)}</div>
        <div class="cal-meta">${lista.length} ${lista.length === 1 ? 'trade' : 'trades'} · ${c.tp}T ${c.sl}S${c.be ? ` ${c.be}BE` : ''}</div>
      </div>`;
    } else if (sin.has(iso)) {
      nSin++;
      cls.push('btcal-sin');
      cuerpo = '<div class="cal-body"><div class="btcal-sin-txt">Sin trade</div></div>';
    }
    if (iso === hoy) cls.push('cal-today');
    if (iso === diaSel) cls.push('selected');
    html += `<div class="${cls.join(' ')}" data-dia="${iso}"><div class="cal-num">${d}</div>${cuerpo}</div>`;
  }

  const pMes = pnlPct(delMes);
  const resumen = conTrades || nSin
    ? `<b>${conTrades + nSin}</b> ${conTrades + nSin === 1 ? 'día backtesteado' : 'días backtesteados'}: ${conTrades} con trades (${nTrades}) y ${nSin} sin trade${nTrades ? ` · <span class="${pMes > 0 ? 'pos' : pMes < 0 ? 'neg' : ''}">${fmtPct(pMes, 1)}</span>` : ''}`
    : 'Sin backtesting este mes';

  el.innerHTML = `
    <div class="btcal-top">
      <div class="cal-controls">
        <button type="button" class="cal-btn" data-mes="-1" aria-label="Mes anterior">‹</button>
        <div class="cal-month-label">${MONTHS_ES[m]} ${y}</div>
        <button type="button" class="cal-btn" data-mes="1" aria-label="Mes siguiente">›</button>
      </div>
      <div class="btcal-res">${resumen}</div>
    </div>
    <div class="cal-dow-row">${['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map(x => `<div class="cal-dow">${x}</div>`).join('')}</div>
    <div class="cal-grid">${html}</div>
    <div class="cal-legend">
      <div class="cl-item"><div class="cl-dot" style="background:var(--green);"></div>Positivo</div>
      <div class="cl-item"><div class="cl-dot" style="background:var(--red);"></div>Negativo</div>
      <div class="cl-item"><div class="cl-dot" style="background:var(--orange);"></div>Break even</div>
      <div class="cl-item"><div class="cl-dot btcal-sin-dot"></div>Día sin trade</div>
      <div class="cl-item">Pulsa un día para ver sus backtests${lectura ? '' : ' o marcarlo sin trade'}</div>
    </div>
    <div class="btcal-dia"></div>`;

  el.querySelectorAll('[data-mes]').forEach(b => b.addEventListener('click', () => {
    const n = new Date(y, m + Number(b.dataset.mes), 1);
    mesDe[sheet] = { y: n.getFullYear(), m: n.getMonth() };
    pintarCalendarioBt(el, sheet, trades, acciones);
  }));
  el.querySelectorAll('.cal-cell[data-dia]').forEach(c => c.addEventListener('click', () => {
    diaSel = diaSel === c.dataset.dia ? null : c.dataset.dia;
    pintarCalendarioBt(el, sheet, trades, acciones);
  }));

  pintarDia(el.querySelector('.btcal-dia'), sheet, porDia, sin, lectura, acciones);
}

// Lo del día abierto: sus backtests, o la marca de día sin trade.
function pintarDia(box, sheet, porDia, sin, lectura, acciones) {
  if (!box || !diaSel) return;
  const dia = diaSel;
  const lista = porDia.get(dia) || [];
  const marcado = sin.has(dia);
  const nuevo = !lectura && acciones.onNuevo ? `<button type="button" class="btn ghost" data-bt-nuevo>+ Nuevo backtest de este día</button>` : '';
  let texto, botones = '';
  if (lista.length) {
    texto = `${lista.length} ${lista.length === 1 ? 'backtest' : 'backtests'}`;
    botones = nuevo;
  } else if (marcado) {
    texto = 'Día sin trade: ya está backtesteado y no hubo operación.';
    if (!lectura) botones = `<button type="button" class="btn ghost" data-sin="0">Quitar la marca</button>${nuevo}`;
  } else {
    texto = 'Sin backtests este día.';
    if (!lectura) botones = `<button type="button" class="btn primary" data-sin="1">Marcar día sin trade</button>${nuevo}`;
  }
  box.innerHTML = `
    <div class="btcal-dia-top">
      <div><b>${formatDateEs(dia)}</b> <span class="btcal-dia-txt">· ${texto}</span></div>
      <div class="btcal-dia-acc">${botones}</div>
    </div>
    ${lista.length ? '<div class="btcal-dia-tabla"></div>' : ''}`;

  box.querySelectorAll('[data-sin]').forEach(b => b.addEventListener('click', () => {
    const dias = diasSinTrade(sheet);
    if (b.dataset.sin === '1') dias.add(dia); else dias.delete(dia);
    guardarSinTrade(sheet, dias);
  }));
  box.querySelector('[data-bt-nuevo]')?.addEventListener('click', () => acciones.onNuevo(dia));
  if (lista.length) {
    renderTradeTable(box.querySelector('.btcal-dia-tabla'), lista, {
      canDelete: true, variant: 'backtest', showFilters: false, emptyMsg: 'Sin backtests.',
      onView: acciones.onView, onEdit: acciones.onEdit, onDelete: acciones.onDelete,
    });
  }
}
