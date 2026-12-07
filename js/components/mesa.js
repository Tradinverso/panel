// Columna "Hoy" (antes "Mesa"; el código conserva ese nombre): columna
// izquierda sticky (260 px) con lo que hay que tener a mano mientras se opera.
// Cada cosa en su propia caja: diario de hoy · noticias de alto impacto ·
// próximos directos · cuentas activas · Formación · Prop firms. El checklist
// pre-sesión se abre desde el Dashboard. (La regla del día sale
// como aviso al abrir la app: components/regla-aviso.js.)
// Se recoge en una barrita de 58 px con indicadores (mini-pastilla por cuenta,
// anillo del checklist, directo en curso, hora de la próxima noticia).
// El estado abierto/recogido se guarda en las preferencias (appearance.mesa).
// Sustituye a la barra lateral de navegación: la navegación va arriba (topbar.js).

import { state } from '../state.js';
import { auth } from '../auth.js';
import { appearance } from '../appearance.js';
import { accountStats, fmtUsd, lastActivity, daysSince } from '../utils/account-stats.js';
import { unidadesRotacion, unidadActiva } from '../utils/futures-risk.js';
import { checklistProgress } from '../utils/checklist-items.js';
import { todayLocal } from '../utils/timezone.js';
import { openChecklistModal } from './checklist-modal.js';
import { clockParts } from './topbar.js';
import { icon } from './icons.js';
import { STRATEGIES, sheetLabel } from '../utils/strategy-config.js';
import { ringSvg } from './ring.js';
import { getHoyData, onHoyData, noticiasDeHoy, noticiasDeLaSemana, proximosDirectos, horaEn, diaCortoEn, directosDeLaSemana } from '../utils/hoy-data.js';
import { tituloEs } from '../utils/noticias-es.js';
import { openDiarioModal } from './diario-modal.js';
import { hoy as hoyDiario, estadoDia, tradesDe } from '../utils/diario.js';
import { irAFirmas } from './firmas.js';
import { FIRMAS } from '../utils/firmas.js';
import { limiteSL, cortacircuitosActivo } from '../utils/breaker.js';

// Botón «Prop firms»: lleva los logos de las primeras firmas de la lista (la
// destacadas primero) para que se reconozca de un vistazo; el resto, «+N».
const LOGOS_CTA = 5;
function firmasCtaHtml() {
  const firmas = FIRMAS.filter(f => f.tipo !== 'herramienta');
  const orden = [...firmas.filter(f => f.destacada), ...firmas.filter(f => !f.destacada)];
  const conLogo = orden.filter(f => f.logo).slice(0, LOGOS_CTA);
  const resto = firmas.length - conLogo.length;
  return `<span class="mesa-firmas">${conLogo.map(f => `<i class="${f.lleno ? 'lleno' : ''}" style="background:${f.fondo || '#fff'}" title="${escapeHtml(f.nombre)}"><img src="${escapeHtml(f.logo)}" alt=""></i>`).join('')}${resto > 0 ? `<b>+${resto}</b>` : ''}</span>`;
}

const FORMACION_URL = 'https://tradinverso.thinkific.com/enrollments';
// Curso de Thinkific donde se suben todos los diferidos de los directos.
// Ojo: con /take/ abre el curso por dentro (el reproductor); sin /take/ abre
// la página de presentación, que no es lo que quiere ver un alumno.
const DIFERIDOS_URL = 'https://tradinverso.thinkific.com/courses/take/mastering-directos-course';
// Directos que NO se graban: una vez emitidos no llevan enlace al diferido.
const SIN_DIFERIDO = [/caf[eé] de los viernes/i];
const tieneDiferido = d => !SIN_DIFERIDO.some(re => re.test(d.title || ''));
// Calendario económico completo (la lista de la caja sale de Forex Factory).
const INVESTING_URL = 'https://es.investing.com/economic-calendar';
// Canal de la comunidad en Discord (dirección directa, NO una invitación:
// solo abre a quien ya es miembro del servidor).
const DISCORD_URL = 'https://discord.com/channels/1306561566958817280/1426808153839767553';


let unsubAuth = null;
let unsubState = null;
let unsubHoy = null;
let newsScope = 'hoy';   // 'hoy' | 'semana' (conmutador de la caja de noticias)

// La columna depende de la hora (directo en curso, noticia ya pasada): se
// repinta sola cada minuto mientras esté montada y no haya nada abierto encima.
setInterval(() => {
  const el = document.getElementById('mesa');
  if (el && el.firstChild && auth.currentUser && !document.hidden) renderMesa(el);
}, 60000);

// "Lucid 25K", "E2T 50K"
function shortName(c) {
  const cap = c.capital >= 1000 ? Math.round(c.capital / 1000) + 'K' : String(c.capital || '');
  return `${c.empresa || 'Cuenta'} ${cap}`.trim();
}
// "LUC", "E2T"
function abbr(c) {
  const s = String(c.empresa || 'CTA').replace(/[^A-Za-z0-9]/g, '');
  return (s.slice(0, 3) || 'CTA').toUpperCase();
}

// SL de HOY en esta cuenta (regla del plan: 1 SL por cuenta y día).
function slToday(c, trades, today) {
  let n = 0;
  for (const t of trades) {
    if (t.date !== today || t.result !== 'SL') continue;
    if (Array.isArray(t.accounts) && t.accounts.some(a => a.accountId === c.id)) n++;
  }
  return n;
}

// Estrategias que opera la cuenta (según los trades asignados).
function stratsOf(c, trades) {
  const set = new Set();
  for (const t of trades) {
    if (Array.isArray(t.accounts) && t.accounts.some(a => a.accountId === c.id) && STRATEGIES[t.sheet]) set.add(sheetLabel(t.sheet));
  }
  return [...set].join(' · ') || (c.tipo === 'Futuros' ? 'Futuros' : 'CFD');
}

// Con muchas cuentas la columna no las enseña todas: solo las que importan hoy.
// Orden: 1) la que TOCA usar según la rotación, 2) las operadas hoy, 3) las que
// llevan días sin operar (las de fondeo caducan por inactividad; mismos
// umbrales que en Cuentas: aviso a los 7 días, alerta a los 14), 4) el resto,
// de la más reciente a la más parada. Se enseñan las primeras MAX_CUENTAS y el
// resto queda a un clic, en Cuentas.
const MAX_CUENTAS = 4;
const DIAS_AVISO = 7;
const DIAS_ALERTA = 14;

// Cuentas a las que les toca el próximo trade según la rotación de riesgo
// (CFD: la cuenta activa; Futuros: todas las de la unidad activa). Sin módulo
// de riesgo, o con una sola cuenta en la rotación, no hay turno que marcar.
function idsEnTurno() {
  const ids = new Set();
  const cfg = state.config || {};
  if (state.riesgoActivo('CFD')) {
    const rot = state.rotacionOrdenada();
    if (rot.length >= 2) ids.add((rot.find(c => c.id === cfg.rotacionActivaId) || rot[0]).id);
  }
  if (state.riesgoActivo('Futuros')) {
    const units = unidadesRotacion(state.cuentas, cfg.futRotacionOrden || []);
    const act = units.length >= 2 ? unidadActiva(units, cfg.futRotacionActiva) : null;
    if (act) act.cuentas.forEach(c => ids.add(c.id));
  }
  return ids;
}

function accountsData() {
  const trades = state.trades || [];
  const today = todayLocal(auth.timezone());
  const turno = idsEnTurno();
  // Cortacircuitos (Ajustes → Módulos): con el límite de SL del día alcanzado,
  // la cuenta sale «Parada hoy». El «SL hoy x/N» usa ese límite (1 si no hay).
  const lim = limiteSL();
  const cc = cortacircuitosActivo();
  const lista = (state.cuentas || [])
    .filter(c => c.status === 'activa' && state.cuentaConSeguimiento(c))
    .map(c => {
      const s = accountStats(c, trades);
      const objPct = c.targetPct > 0 ? c.targetPct : 0;
      const objUsd = objPct > 0 ? c.capital * objPct / 100 : (c.targetUsd || 0);
      const progress = objUsd > 0 ? Math.max(0, Math.min(100, s.profitTotalUsd / objUsd * 100)) : null;
      const dias = daysSince(lastActivity(c, trades).date);
      const opHoy = trades.some(t => t.date === today && Array.isArray(t.accounts) && t.accounts.some(a => a.accountId === c.id));
      const enTurno = turno.has(c.id);
      const parada = !opHoy && dias != null && dias >= DIAS_AVISO;
      const sl = slToday(c, trades, today);
      return {
        c, s, progress,
        name: shortName(c), abbr: abbr(c),
        pct: s.equityPct, balance: s.equityUsd,
        sl, lim, stopHoy: cc && sl >= lim,
        strats: stratsOf(c, trades),
        enTurno, opHoy, dias, parada,
        alerta: parada && dias >= DIAS_ALERTA,
        orden: enTurno ? 0 : opHoy ? 1 : parada ? 2 : 3,
      };
    });
  // Las paradas, de más a menos días; el resto, de la más reciente a la más parada.
  const d = a => (a.dias == null ? 1e9 : a.dias);
  return lista.sort((a, b) => a.orden - b.orden || (a.orden === 2 ? d(b) - d(a) : d(a) - d(b)));
}
// Las que caben en la columna. Si las que tocan y las de hoy llenan el hueco
// (un grupo de copiado son varias cuentas), el último sitio es para la más
// parada: es la que puede caducar y no debe quedar escondida.
function cuentasVisibles(accs) {
  if (accs.length <= MAX_CUENTAS) return accs;
  const vis = accs.slice(0, MAX_CUENTAS);
  if (!vis.some(a => a.parada)) {
    const masParada = accs.find(a => a.parada);
    if (masParada) vis[MAX_CUENTAS - 1] = masParada;
  }
  return vis;
}
// "9 días sin operar"
const sinOperar = a => `${a.dias} día${a.dias === 1 ? '' : 's'} sin operar`;

function fmtPct(v) {
  const sign = v > 0 ? '+' : (v < 0 ? '−' : '');
  return `${sign}${Math.abs(v).toFixed(1)}%`;
}

// Estado de un directo respecto a ahora: en curso, empieza pronto (< 30 min) o futuro.
function estadoDirecto(d, ahora) {
  const ini = Date.parse(d.t);
  const fin = d.end ? Date.parse(d.end) : ini + 90 * 60000;
  if (ini <= ahora && fin > ahora) return { tipo: 'live' };
  const min = Math.round((ini - ahora) / 60000);
  if (min > 0 && min <= 30) return { tipo: 'soon', min };
  return { tipo: 'next' };
}
const safeUrl = u => (typeof u === 'string' && /^https:\/\//i.test(u)) ? u : '';

export function renderMesa(container) {
  if (!container) return;
  if (!unsubAuth)  unsubAuth  = auth.on(() => renderMesa(container));
  if (!unsubState) unsubState = state.on(() => renderMesa(container));
  if (!unsubHoy)   unsubHoy   = onHoyData(() => renderMesa(container));

  const open = appearance.get().mesa;
  document.body.classList.toggle('mesa-closed', !open);

  if (!auth.currentUser) { container.innerHTML = ''; return; }

  const accs = accountsData();
  const accsVis = cuentasVisibles(accs);
  const accsResto = accs.length - accsVis.length;
  const paradasOcultas = accs.filter(a => a.parada && !accsVis.includes(a)).length;
  const diaEst = estadoDia(hoyDiario());
  const diaTrades = tradesDe(hoyDiario()).length;
  const chk = checklistProgress();
  const clock = clockParts();
  const colorOf = v => v > 0 ? 'var(--green)' : (v < 0 ? 'var(--red)' : 'var(--muted)');

  // Noticias de alto impacto y próximos directos (datos públicos, ver hoy-data.js)
  const tz = auth.timezone();
  const hoyData = getHoyData();
  const { hoy: noticias, proxima } = noticiasDeHoy(hoyData, tz);
  const semana = noticiasDeLaSemana(hoyData, tz);
  const directos = proximosDirectos(hoyData, 3);
  const newsUrl = INVESTING_URL;
  const ahora = Date.now();
  const sigHoy = noticias.find(n => Date.parse(n.t) > ahora) || null;   // próxima de hoy aún por salir
  const enDirecto = directos.find(d => estadoDirecto(d, ahora).tipo === 'live') || null;

  const newsRow = n => `
    <div class="mesa-news ${Date.parse(n.t) <= ahora ? 'past' : ''}" title="${escapeHtml(n.cur + ' · ' + tituloEs(n.title) + (tituloEs(n.title) !== n.title ? ' — ' + n.title : ''))}${n.forecast ? ' · previsión ' + escapeHtml(n.forecast) : ''}${n.previous ? ' · anterior ' + escapeHtml(n.previous) : ''}">
      <span class="mesa-news-time">${horaEn(n.t, tz)}</span>
      <span class="mesa-news-dot"></span>
      <span class="mesa-news-txt"><b>${escapeHtml(n.cur)}</b> ${escapeHtml(tituloEs(n.title))}${n.forecast || n.previous ? `<small>${n.forecast ? 'prev. ' + escapeHtml(n.forecast) : ''}${n.forecast && n.previous ? ' · ' : ''}${n.previous ? 'ant. ' + escapeHtml(n.previous) : ''}</small>` : ''}</span>
    </div>`;

  // «Evita operar en la noticia»: solo si a una noticia de hoy le faltan 15 min o menos.
  const inminente = noticias.find(n => { const m = (Date.parse(n.t) - ahora) / 60000; return m >= 0 && m <= 15; }) || null;
  avisoActual = inminente ? inminente.t : '';

  let newsBody;
  if (newsScope === 'semana') {
    newsBody = semana.length
      ? semana.map(g => `<div class="mesa-news-day ${g.esHoy ? 'hoy' : ''}">${escapeHtml(g.label)}${g.esHoy ? ' · hoy' : ''}</div>${g.items.map(newsRow).join('')}`).join('')
      : `<div class="mesa-empty">Esta semana no quedan noticias de alto impacto.</div>`;
  } else {
    newsBody = noticias.length
      ? noticias.map(newsRow).join('') + (inminente ? `<div class="mesa-news-warn">Evita operar en la noticia</div>` : '')
      : `<div class="mesa-empty">Hoy no hay noticias de alto impacto.${proxima ? ` Próxima: <b>${diaCortoEn(proxima.t, tz)} · ${horaEn(proxima.t, tz)}</b> ${escapeHtml(proxima.cur)} ${escapeHtml(tituloEs(proxima.title))}.` : ''}</div>`;
  }
  const newsBox = !hoyData ? '' : `
      <section class="card mesa-box">
        <div class="mesa-block-head">
          <h2>Alto impacto</h2>
          <div class="mesa-mini-seg" role="group" aria-label="Periodo de noticias">
            <button type="button" class="${newsScope === 'hoy' ? 'on' : ''}" data-news-scope="hoy">Hoy</button>
            <button type="button" class="${newsScope === 'semana' ? 'on' : ''}" data-news-scope="semana">Semana</button>
          </div>
        </div>
        <div class="mesa-source" title="Lista sacada del calendario de Forex Factory: solo carpeta roja (alto impacto) de USD, EUR y GBP, en tu hora."><span class="mesa-news-dot"></span>Forex Factory · carpeta roja</div>
        ${newsBody}
        <a class="mesa-link mesa-foot-link" href="${INVESTING_URL}" target="_blank" rel="noopener noreferrer" title="Calendario económico de Investing (3 estrellas = alto impacto)">Ver calendario de Investing ↗</a>
      </section>`;

  const directoRow = d => {
    // Ya emitido: fila atenuada. Al pulsarla abre el curso donde están todos los
    // diferidos (o su grabación concreta, si el evento del calendario la trae).
    if (d.pasado) {
      const rec = safeUrl(d.rec);
      // Los que no se graban (Café de los Viernes) quedan solo como emitidos.
      if (!rec && !tieneDiferido(d)) return `<div class="mesa-live past" title="Directo ya emitido · este no se graba">
        <span class="mesa-live-when">${diaCortoEn(d.t, tz)} · ${horaEn(d.t, tz)}</span>
        <span class="mesa-live-title">${escapeHtml(d.title)}</span>
      </div>`;
      return `<a class="mesa-live past" href="${escapeHtml(rec || DIFERIDOS_URL)}" target="_blank" rel="noopener noreferrer" title="${rec ? 'Ver la grabación de este directo' : 'Directo ya emitido · ver los diferidos'}">
        <span class="mesa-live-when">${diaCortoEn(d.t, tz)} · ${horaEn(d.t, tz)}<span class="mesa-live-rec">${rec ? 'Ver diferido' : 'Diferido'} ↗</span></span>
        <span class="mesa-live-title">${escapeHtml(d.title)}</span>
      </a>`;
    }
    const st = estadoDirecto(d, ahora);
    // El enlace para entrar se ofrece todo el día en el directo de HOY (es el
    // que importa); en los de otros días, solo cuando falta menos de 30 min.
    const url = (d.esHoy || st.tipo === 'live' || st.tipo === 'soon') ? safeUrl(d.url) : '';
    const cuando = st.tipo === 'live' ? '<span class="mesa-live-badge">● En directo</span>'
      : st.tipo === 'soon' ? `<span class="mesa-live-soon">Empieza en ${st.min} min</span> · ${horaEn(d.t, tz)}`
      : d.esHoy ? `<span class="mesa-live-hoy">Hoy</span> · ${horaEn(d.t, tz)}`
      : `${diaCortoEn(d.t, tz)} · ${horaEn(d.t, tz)}`;
    const cls = `${st.tipo}${d.esHoy ? ' hoy' : ''}`;
    const inner = `
        <span class="mesa-live-when">${cuando}</span>
        <span class="mesa-live-title">${escapeHtml(d.title)}${url ? ' <span class="mesa-live-go">↗</span>' : ''}</span>`;
    return url
      ? `<a class="mesa-live ${cls}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${st.tipo === 'live' ? 'Entrar al directo' : 'Abrir el enlace del directo'}">${inner}</a>`
      : `<div class="mesa-live ${cls}"${safeUrl(d.url) ? ' title="El enlace para entrar aparece 30 min antes de empezar"' : ''}>${inner}</div>`;
  };
  const semanaDirectos = directosDeLaSemana(hoyData, tz);
  const directosBox = !semanaDirectos.length ? '' : `
      <section class="card mesa-box ${enDirecto ? 'has-live' : ''}">
        <div class="mesa-block-head"><h2>Directos de la semana</h2><a class="mesa-link" href="${DISCORD_URL}" target="_blank" rel="noopener noreferrer" title="Comunidad de Tradinverso en Discord">Discord ↗</a></div>
        ${semanaDirectos.map(directoRow).join('')}
      </section>`;

  if (open) {
    container.innerHTML = `
      <div class="mesa-head">
        <span class="mesa-title">Hoy · ${clock.ddmm}</span>
        <button type="button" class="mesa-toggle" id="mesaToggle" aria-label="Recoger la columna Hoy">‹ Recoger</button>
      </div>

      <section class="card mesa-box">
        <button type="button" class="mesa-chk mesa-dia" id="mesaDiario" title="Abrir el diario de hoy: diario inverso, trades y diario del trader">
          <span class="mesa-chk-head"><b>Diario de hoy</b><span class="${diaEst.plan && diaEst.review ? 'ok' : ''}">${diaEst.plan && diaEst.review ? '✓ completo' : !diaEst.plan ? 'falta el inverso' : 'falta cerrar'}</span></span>
          <span class="mesa-dia-steps"><i class="${diaEst.plan ? 'ok' : ''}">Inverso</i><i class="${diaTrades || diaEst.sinOperar ? 'ok' : ''}">${!diaTrades && diaEst.sinOperar ? 'Sin operar' : `${diaTrades} trade${diaTrades === 1 ? '' : 's'}`}</i><i class="${diaEst.review ? 'ok' : ''}">Cierre</i></span>
        </button>
      </section>
      ${newsBox}
      ${directosBox}
      ${state.haySeguimiento() ? `<section class="card mesa-box">
        <div class="mesa-block-head"><h2>Cuentas</h2><a href="#/cuentas" class="mesa-link">${accs.length} activa${accs.length === 1 ? '' : 's'} →</a></div>
        ${accs.length ? accsVis.map(a => `
          <div class="mesa-acc${a.stopHoy ? ' stop' : ''}" title="${escapeHtml(a.name)} · ${fmtPct(a.pct)} · SL hoy ${a.sl}/${a.lim}${a.stopHoy ? ' · parada hoy: ha llegado a tu límite de SL del día' : ''}${a.enTurno ? ' · es la que toca usar según la rotación' : ''}${a.parada ? ' · ' + sinOperar(a) : ''}">
            <div class="mesa-acc-row">
              <span class="mesa-acc-name"><span class="mesa-dot ${a.sl > 0 ? 'bad' : 'ok'}" title="SL hoy ${a.sl}/${a.lim}"></span><span class="mesa-acc-txt">${escapeHtml(a.name)}</span>${a.stopHoy ? '<span class="mesa-acc-tag stop">Parada hoy</span>' : a.enTurno ? '<span class="mesa-acc-tag">Toca</span>' : ''}</span>
              <span class="mesa-acc-pct pnl-value" style="color:${colorOf(a.pct)}">${fmtPct(a.pct)}</span>
            </div>
            ${a.progress != null ? `<div class="mesa-bar" title="Progreso hacia el objetivo de la fase: ${a.progress.toFixed(0)}%"><div style="width:${a.progress}%"></div></div>` : ''}
            <div class="mesa-acc-row sub"><span class="${a.parada ? (a.alerta ? 'mesa-acc-parada alerta' : 'mesa-acc-parada') : ''}">${a.parada ? sinOperar(a) : escapeHtml(a.strats)}</span><span class="pnl-value">${fmtUsd(a.balance)}</span></div>
          </div>`).join('') + (accsResto ? `<a class="mesa-link mesa-foot-link" href="#/cuentas" title="En la columna salen la que toca usar, las operadas hoy y las que llevan días paradas">y ${accsResto} más${paradasOcultas ? ` · <span class="mesa-acc-parada">${paradasOcultas} parada${paradasOcultas === 1 ? '' : 's'}</span>` : ''} →</a>` : '')
        : `<div class="mesa-empty">Sin cuentas activas. <a href="#/cuentas">Añade una →</a></div>`}
      </section>` : ''}
      <a class="card mesa-cta mesa-cta-centro" href="${FORMACION_URL}" target="_blank" rel="noopener noreferrer" title="Cursos y directos de Tradinverso">
        <span class="mesa-cta-centro-in">
          <img class="mesa-logo en-oscuro" src="assets/marca/isotipo-oro.svg" alt="" width="128" height="100">
          <img class="mesa-logo en-claro" src="assets/marca/isotipo-negro.svg" alt="" width="128" height="100">
          <span class="mesa-cta-text"><b>Formación</b><small>Cursos · directos</small></span>
        </span>
        <span class="mesa-cta-arrow">↗</span>
      </a>
      ${state.viewAsUid ? '' : `<a class="card mesa-cta mesa-cta-centro mesa-cta-firmas" href="#/cuentas" data-firmas title="Las firmas de fondeo que usamos en Tradinverso, con sus enlaces y códigos">
        <span class="mesa-cta-text"><b class="mesa-firmas-tit">Prop firms · códigos</b>${firmasCtaHtml()}</span>
        <span class="mesa-cta-arrow">→</span>
      </a>`}
      ${hoyData ? '' : `<a class="card mesa-cta" href="${newsUrl}" target="_blank" rel="noopener noreferrer" title="Calendario económico de Investing">
        <span class="mesa-cta-ic alt">${icon('noticias')}</span>
        <span class="mesa-cta-text"><b>Noticias</b><small>Calendario económico</small></span>
        <span class="mesa-cta-arrow">↗</span>
      </a>`}
    `;
    container.querySelectorAll('[data-news-scope]').forEach(b => b.addEventListener('click', () => {
      newsScope = b.dataset.newsScope;
      renderMesa(container);
    }));
  } else {
    const liveUrl = enDirecto ? safeUrl(enDirecto.url) : '';
    container.innerHTML = `
      <div class="card mesa-rail" aria-label="Columna Hoy recogida">
        <button type="button" class="mesa-rail-open" id="mesaToggle" aria-label="Abrir la columna Hoy" title="Abrir: checklist, noticias, directos y cuentas">›</button>
        <span class="mesa-rail-title">Hoy</span>
        ${enDirecto ? (liveUrl
          ? `<a class="mesa-rail-live" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer" title="En directo ahora: ${escapeHtml(enDirecto.title)} · pulsa para entrar">LIVE</a>`
          : `<span class="mesa-rail-live" title="En directo ahora: ${escapeHtml(enDirecto.title)}">LIVE</span>`) : ''}
        ${accsVis.map(a => `
          <div class="mesa-pill${a.enTurno ? ' turno' : ''}${a.stopHoy ? ' stop' : ''}" title="${escapeHtml(a.name)} · ${fmtPct(a.pct)} · SL hoy ${a.sl}/${a.lim}${a.stopHoy ? ' · parada hoy' : ''}${a.enTurno ? ' · toca usarla' : ''}${a.parada ? ' · ' + sinOperar(a) : ''}">
            <span class="mesa-pill-abbr">${escapeHtml(a.abbr)}</span>
            <span class="mesa-pill-bar" style="background:${colorOf(a.pct)}"></span>
            <span class="mesa-pill-sl">${a.sl}/${a.lim}</span>
          </div>`).join('')}
        <span class="mesa-sep"></span>
        <button type="button" class="mesa-ring" id="mesaChecklist" title="Checklist pre-sesión · ${chk.done}/${chk.total}">${ringSvg({ progress: chk.total ? chk.done / chk.total : 0, color: chk.done === chk.total ? 'var(--green)' : 'var(--accent)', width: 10 })}<span>${chk.done}/${chk.total}</span></button>
        <button type="button" class="mesa-rail-link mesa-rail-dia ${diaEst.plan && diaEst.review ? 'ok' : diaEst.plan ? 'half' : ''}" id="mesaDiario" title="Diario de hoy · ${!diaEst.plan ? 'falta el diario inverso' : !diaEst.review ? 'falta el diario del trader' : 'completo'}" aria-label="Diario de hoy">${icon('nota')}</button>
        <span class="mesa-sep"></span>
        <a class="mesa-rail-link" href="${FORMACION_URL}" target="_blank" rel="noopener noreferrer" title="Formación · cursos y directos" aria-label="Formación">${icon('formacion')}</a>
        ${state.viewAsUid ? '' : `<a class="mesa-rail-link" href="#/cuentas" data-firmas title="Prop firms · las que usamos y sus códigos" aria-label="Prop firms">${icon('edificio')}</a>`}
        ${sigHoy
          ? `<a class="mesa-rail-news" href="${newsUrl}" target="_blank" rel="noopener noreferrer" title="Noticia de alto impacto hoy a las ${horaEn(sigHoy.t, tz)}: ${escapeHtml(sigHoy.cur + ' ' + tituloEs(sigHoy.title))}">${horaEn(sigHoy.t, tz)}</a>`
          : `<a class="mesa-rail-link" href="${newsUrl}" target="_blank" rel="noopener noreferrer" title="${hoyData ? (noticias.length ? 'Las noticias de alto impacto de hoy ya han salido' : 'Hoy no hay noticias de alto impacto') : 'Noticias · calendario económico'}" aria-label="Noticias">${icon('noticias')}</a>`}
      </div>
    `;
  }
  // Checklist: anillo (columna recogida) o fila con barra (abierta)
  const chkBtn = container.querySelector('#mesaChecklist');
  if (chkBtn) chkBtn.addEventListener('click', () => openChecklistModal(() => renderMesa(container)));
  container.querySelectorAll('[data-firmas]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); irAFirmas(); }));
  const diaBtn = container.querySelector('#mesaDiario');
  if (diaBtn) diaBtn.addEventListener('click', () => openDiarioModal());

  container.querySelector('#mesaToggle').addEventListener('click', () => {
    appearance.set({ mesa: !open });
    renderMesa(container);
    // La marca de la barra de arriba ocupa el ancho de la columna: al abrirla
    // o recogerla, la barra tiene que volver a encajarse.
    window.dispatchEvent(new Event('resize'));
  });

  ajustarMesa(container);
  vigilarAviso(container);
  if (!conResize) {
    conResize = true;
    let t = null;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => ajustarMesa(container), 120); });
    container.addEventListener('scroll', () => marcarDesborde(container), { passive: true });
  }
}

// La columna está FIJA en pantalla (css/shell.css) y tiene que verse entera sin
// scroll. Si el contenido no cabe en el alto de la ventana se reduce un poco a
// escala (mismo contenido, más pequeño), con un tope para que siga leyéndose;
// por debajo de ese tope la columna tiene su propio scroll, sin barra a la
// vista y difuminada por abajo. En móvil no tiene alto fijo y no se toca.
const ESCALA_MIN = 0.8;
let conResize = false;
// Clave del aviso «Evita operar en la noticia» pintado ahora mismo: un reloj
// repinta la columna cuando cambia (entra o sale la ventana de 15 minutos).
let avisoActual = '';
let relojAviso = null;
function vigilarAviso(container) {
  if (relojAviso) return;
  relojAviso = setInterval(() => {
    const data = getHoyData();
    if (!data || !document.body.contains(container)) return;
    const ahora = Date.now();
    const { hoy } = noticiasDeHoy(data, auth.timezone());
    const n = hoy.find(x => { const m = (Date.parse(x.t) - ahora) / 60000; return m >= 0 && m <= 15; });
    if ((n ? n.t : '') !== avisoActual) renderMesa(container);
  }, 30000);
}
// ¿Queda contenido por debajo o por arriba de lo que se ve? Se difumina ese borde.
function marcarDesborde(container) {
  const resto = container.scrollHeight - container.clientHeight - container.scrollTop;
  container.classList.toggle('mesa-mas', resto > 2);
  container.classList.toggle('mesa-menos', container.scrollTop > 2);
}
function ajustarMesa(container) {
  container.style.removeProperty('--mesa-zoom');
  // Dónde empieza la columna: justo debajo de la barra de arriba, que también
  // es fija. Se mide (la barra puede ocupar dos filas) y la hoja de estilos
  // coloca la columna ahí.
  const fila = container.parentElement;
  if (fila) container.style.setProperty('--mesa-top', Math.max(14, Math.round(fila.getBoundingClientRect().top + window.scrollY)) + 'px');
  if (!document.body.classList.contains('mesa-closed')) {
    let z = 1;
    for (let i = 0; i < 3; i++) {
      const cabe = container.clientHeight, pide = container.scrollHeight;
      if (!cabe || pide <= cabe + 1) break;
      z = Math.max(ESCALA_MIN, z * cabe / pide - 0.005);
      container.style.setProperty('--mesa-zoom', z.toFixed(3));
      if (z === ESCALA_MIN) break;
    }
  }
  marcarDesborde(container);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
