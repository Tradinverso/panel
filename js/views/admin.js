import { ic } from '../components/icons.js';
// Panel admin "Mis Alumnos". Lista alumnos con métricas, permite crear nuevos
// y entrar al dashboard de cada uno en modo solo-lectura.

import { auth, authErrorMsg } from '../auth.js';
import { sync } from '../sync.js';
import { firebaseConfig } from '../firebase.js';
import { state } from '../state.js';
import { router } from '../router.js';
import { winrate, pnlPct, pnlPctReal, currentSlStreak, tradeCounts } from '../utils/calculations.js';
import { countDangerAlerts } from '../utils/diagnostics.js';
import { puntuacionDisciplina } from '../utils/disciplina.js';
import { openDisciplinaModal } from '../components/disciplina-modal.js';
import { todayLocal } from '../utils/timezone.js';
import { avatarInner } from '../utils/avatar.js';
import { liquidezActivaDe } from '../utils/liquidez.js';
import { resetGrupoCache } from './grupo.js';
import { STRATEGIES, SHEETS } from '../utils/strategy-config.js';
import { fmtPct, fmtPctNoSign } from '../utils/number-format-es.js';
import { openModal, closeModal } from '../components/modal.js';
import {
  generateBackup, downloadBackup, pickBackupTarget, getLastBackupDate, setLastBackupDate,
  daysSinceLastBackup, formatBackupDate,
  parseBackupFile, summarizeBackup, restoreBackup,
} from '../utils/backup.js';

let cache = null;
let cacheUid = null;
let searchQuery = '';
// Orden de la tabla: columna y sentido (1 = ascendente). Al pulsar un título
// se ordena por él; pulsar otra vez invierte el sentido.
let orden = { key: 'nombre', dir: 1 };

// ¿Tiene Liquidez activa? Con sus trades Y sus backtests, como la ve él.
const liqDe = s => liquidezActivaDe(s.profile, s.trades, s.backtests);
// Los trades y backtests de un alumno como él los ve: sin Liquidez si la tiene
// desactivada. Los backtests NO TOMADOS no cuentan (como en su Backtesting).
const tradesDe = s => liqDe(s) ? (s.trades || []) : (s.trades || []).filter(t => t.sheet !== 'LIQUIDEZ');
const backtestsDe = s => (s.backtests || [])
  .filter(b => b && b.not_taken !== true && (liqDe(s) || b.sheet !== 'LIQUIDEZ'));

// La disciplina de cada alumno se calcula una vez por carga del listado.
function disciplinaDe(s) {
  if (!s._disc) s._disc = puntuacionDisciplina(tradesDe(s), s.reflections || [], todayLocal(auth.timezone()));
  return s._disc;
}

// Milisegundos de una fecha guardada: número, 'AAAA-MM-DD' o Timestamp.
function msDe(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  const n = Date.parse(String(v).length === 10 ? v + 'T12:00:00' : v);
  return isNaN(n) ? 0 : n;
}

// Las cifras de cada alumno, calculadas una vez por carga del listado (se
// borran con `delete s._m` cuando cambia algo que las afecta, como Liquidez).
function metricasDe(s) {
  if (s._m) return s._m;
  const tr = tradesDe(s);
  const bts = backtestsDe(s);
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const mes = tr.filter(t => (t.date || '').startsWith(ym));
  // Último trade: por la fecha del trade (importar trades viejos no cuenta como
  // actividad). Último backtest: por cuándo lo apuntó, porque su fecha es la
  // del gráfico histórico.
  const ultTrade = tr.reduce((m, t) => Math.max(m, msDe(t.date)), 0);
  const ultBt = bts.reduce((m, b) => Math.max(m, msDe(b.createdAt)), 0);
  s._m = {
    tr, counts: tradeCounts(tr), wr: winrate(tr), pnl: pnlPct(tr), pnlReal: pnlPctReal(tr),
    mesN: mes.length, pnlMes: pnlPct(mes), streak: currentSlStreak(tr), alertas: countDangerAlerts(tr),
    btN: bts.length, btWr: winrate(bts), btUlt: ultBt,
    ult: Math.max(ultTrade, ultBt),
  };
  return s._m;
}

// «hoy», «ayer», «hace 5 días», «hace 3 sem.» o la fecha si es de hace más.
function haceCuanto(ms) {
  if (!ms) return { txt: '–', dias: Infinity };
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const d1 = new Date(ms); d1.setHours(0, 0, 0, 0);
  const dias = Math.max(0, Math.round((d0 - d1) / 86400e3));
  const txt = dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : dias < 7 ? `hace ${dias} días`
    : dias < 35 ? `hace ${Math.floor(dias / 7)} sem.`
    : new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: dias > 300 ? '2-digit' : undefined });
  return { txt, dias };
}
const fechaLarga = ms => ms ? new Date(ms).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '';

// Reset de cache cuando cambia el admin que usa la app (logout o cambio de cuenta).
auth.on(() => {
  if (auth.uid() !== cacheUid) {
    cache = null;
    cacheUid = auth.uid();
  }
});

// El EQUIPO también entra aquí, en solo lectura: ve el listado con resultados
// y puede abrir a cualquier alumno, pero no tiene backup, restaurar, crear,
// pausar ni eliminar, ni cambia nivel, permisos ni Liquidez.
const esAdmin = () => auth.isAdmin();

export function adminView(container) {
  if (!auth.veAlumnos()) {
    router.go('#/dashboard');
    return;
  }
  render(container);
}

async function render(container) {
  // Banner si actualmente estás viendo a un alumno
  const viewingNow = state.viewAsUid && state.viewAsProfile;
  const viewingBanner = viewingNow ? `
    <div class="imp-banner" style="margin-bottom:20px;">
      <div class="imp-banner-icon">${ic('pin')}</div>
      <div class="imp-banner-text">
        Actualmente estás viendo a <strong>${escapeHtml(state.viewAsProfile.nombre || state.viewAsProfile.email)}</strong>
        <span class="meta">${esAdmin() ? 'cualquier cambio que hagas afecta a su cuenta' : 'en solo lectura: no puedes cambiar sus datos'}</span>
      </div>
      <button class="btn" id="exitViewAsAdminBtn">↩ Volver a tu cuenta</button>
    </div>
  ` : '';

  const lastBackup = getLastBackupDate();
  const daysSince = daysSinceLastBackup();
  const showBackupWarn = daysSince >= 7;
  const backupTooltip = lastBackup ? `Último backup: ${formatBackupDate(lastBackup)}` : 'Aún no has hecho ningún backup';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Mis Alumnos</h1>
        <div class="sub" id="adminSub">Cargando alumnos…</div>
      </div>
      <div class="page-actions">
        ${esAdmin() ? `<button class="btn" id="backupBtn" title="${backupTooltip}">${ic('descargar')} Backup</button>
        <button class="btn" id="restoreBtn" title="Restaurar desde un archivo de backup">${ic('carpeta')} Restaurar</button>` : ''}
        <button class="btn" id="refreshBtn">↻ Refrescar</button>
        ${esAdmin() ? '<button class="btn primary" id="newStudentBtn">+ Crear nuevo alumno</button>' : ''}
      </div>
    </div>
    ${viewingBanner}
    ${showBackupWarn && esAdmin() ? `
      <div class="backup-warn">
        ⚠ <strong>Backup pendiente</strong> — tu último backup fue ${lastBackup ? `hace ${daysSince} días (${formatBackupDate(lastBackup)})` : 'nunca'}.
        <button class="btn primary" id="backupBtnInline">Crear ahora</button>
      </div>
    ` : ''}
    <div id="studentsContent" class="card">
      <div class="loader"><div class="spinner"></div><div>Cargando alumnos…</div></div>
    </div>
    <div id="pausedContent"></div>
  `;

  const exitBtn = container.querySelector('#exitViewAsAdminBtn');
  if (exitBtn) {
    exitBtn.addEventListener('click', async () => {
      await state.exitViewAs();
      render(container);
    });
  }

  container.querySelector('#refreshBtn').addEventListener('click', () => {
    cache = null;
    render(container);
  });
  container.querySelector('#newStudentBtn')?.addEventListener('click', () => {
    openCreateStudentModal(() => { cache = null; render(container); });
  });

  // Backup handler (mismo handler para ambos botones: header + banner)
  async function runBackup() {
    const btnHeader = container.querySelector('#backupBtn');
    const btnInline = container.querySelector('#backupBtnInline');
    const setBtnText = (txt) => {
      if (btnHeader) btnHeader.innerHTML = txt;
      if (btnInline) btnInline.innerHTML = txt;
    };
    const setBtnDisabled = (b) => {
      if (btnHeader) btnHeader.disabled = b;
      if (btnInline) btnInline.disabled = b;
    };
    // Primero, dónde guardarlo (tiene que ser durante el clic). Si cancela, nada.
    const target = await pickBackupTarget();
    if (!target) return;
    setBtnDisabled(true);
    setBtnText('Generando…');
    try {
      const data = await generateBackup((i, total) => {
        setBtnText(`Generando ${i}/${total}…`);
      });
      await downloadBackup(data, target);
      setLastBackupDate();
      render(container);
    } catch (e) {
      console.error('Backup error:', e);
      alert('Error generando backup: ' + (e.message || String(e)));
      setBtnDisabled(false);
      setBtnText(ic('descargar') + ' Backup');
    }
  }
  container.querySelector('#backupBtn')?.addEventListener('click', runBackup);
  const backupInline = container.querySelector('#backupBtnInline');
  if (backupInline) backupInline.addEventListener('click', runBackup);

  container.querySelector('#restoreBtn')?.addEventListener('click', () => openRestoreModal(container));

  try {
    if (!cache) cache = await sync.listStudents({ includePaused: esAdmin() });
    // El equipo no se ve a sí mismo en el listado (sus datos ya son los suyos).
    const lista = esAdmin() ? cache : cache.filter(s => s.uid !== auth.uid());
    paintStudents(container, lista.filter(s => s.profile?.blocked !== true));
    if (esAdmin()) paintPaused(container, lista.filter(s => s.profile?.blocked === true));
  } catch (e) {
    container.querySelector('#studentsContent').innerHTML = `
      <div class="empty">
        <div class="big">⚠</div>
        <div>Error cargando alumnos: ${escapeHtml(e.message || String(e))}</div>
      </div>
    `;
  }
}

function paintStudents(container, students) {
  // Orden alfabético por nombre (cae a email si no hay nombre)
  const sorted = [...students].sort((a, b) => {
    const na = (a.profile?.nombre || a.profile?.email || '').toLowerCase();
    const nb = (b.profile?.nombre || b.profile?.email || '').toLowerCase();
    return na.localeCompare(nb, 'es');
  });
  // Por otra columna: los que no tienen dato van siempre al final.
  if (orden.key !== 'nombre') {
    const val = VALOR_ORDEN[orden.key];
    sorted.sort((a, b) => {
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va - vb) * orden.dir;
    });
  } else if (orden.dir === -1) sorted.reverse();

  // Filtra por búsqueda (nombre + email, case-insensitive)
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? sorted.filter(s => {
        const n = (s.profile?.nombre || '').toLowerCase();
        const e = (s.profile?.email || '').toLowerCase();
        return n.includes(q) || e.includes(q);
      })
    : sorted;

  const sub = container.querySelector('#adminSub');
  if (sub) {
    sub.textContent = q
      ? `${filtered.length} de ${students.length} alumno${students.length !== 1 ? 's' : ''}`
      : `${students.length} alumno${students.length !== 1 ? 's' : ''}`;
  }

  const content = container.querySelector('#studentsContent');
  if (!students.length) {
    content.innerHTML = `
      <div class="empty">
        <div class="big">${ic('alumnos')}</div>
        <div>Aún no has dado de alta a ningún alumno.</div>
        <div style="margin-top:8px;font-size:11px;color:var(--muted);">Pulsa "Crear nuevo alumno" arriba para empezar.</div>
      </div>
    `;
    return;
  }

  content.innerHTML = `
    <div class="admin-search">
      <input type="search" id="adminSearch" class="form-input" placeholder="Buscar alumno por nombre o email…" value="${escAttr(searchQuery)}" autocomplete="off">
      ${q ? `<button class="btn ghost" id="adminSearchClear" title="Limpiar">×</button>` : ''}
    </div>
    ${filtered.length === 0
      ? `<div class="empty">Ningún alumno coincide con "${escapeHtml(searchQuery)}".</div>`
      : `<div class="al-scroll"><table class="data-table al-table">
          <thead><tr>
            ${th('nombre', 'Alumno', 'Nombre y email. Las etiquetas dicen qué permisos tiene.')}
            <th>Nivel</th>
            ${th('trades', 'Trades', 'Trades del journal: total, TP y SL.')}
            ${th('wr', 'WR', 'Winrate del journal. Pasa el ratón por la cifra para verlo por estrategia.')}
            ${th('pnl', 'P&L', 'P&L acumulado: el del sistema en grande y el real debajo.')}
            ${th('mes', 'Mes', 'P&L del mes en curso.')}
            ${th('disc', 'Disciplina', 'Cómo ejecuta, de 0 a 100: plan, sensación, riesgo, diario y resultado. Pulsa la cifra de un alumno para ver el desglose.')}
            ${th('bt', 'Backtesting', 'Backtests tomados: cuántos, su winrate y cuándo apuntó el último. Los no tomados no cuentan.')}
            ${th('act', 'Última actividad', 'Su último trade (por la fecha del trade) o su último backtest (por cuándo lo apuntó). En naranja, si hace dos semanas o más.')}
            <th title="Alertas críticas del diagnóstico y SL seguidos">Alertas</th>
            <th></th>
          </tr></thead>
          <tbody>
            ${filtered.map(s => row(s)).join('')}
          </tbody>
        </table></div>`}
  `;

  // Ordenar por una columna; otra vez, al revés.
  content.querySelectorAll('[data-sort]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sort;
      orden = orden.key === key ? { key, dir: -orden.dir } : { key, dir: DIR_INICIAL[key] || 1 };
      paintStudents(container, students);
    });
  });
  // Permisos de cada alumno (crea alumnos, equipo, Liquidez): en un pop-up.
  content.querySelectorAll('[data-permisos-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const stu = students.find(s => s.uid === btn.dataset.permisosUid);
      if (stu) openPermisosModal(stu, () => paintStudents(container, students));
    });
  });
  // La puntuación abre su desglose.
  content.querySelectorAll('[data-disc-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const stu = students.find(s => s.uid === btn.dataset.discUid);
      if (stu) openDisciplinaModal(disciplinaDe(stu), stu.profile?.nombre || '');
    });
  });

  // Búsqueda en vivo (sin re-fetch, solo re-paint)
  const searchEl = content.querySelector('#adminSearch');
  if (searchEl) {
    searchEl.addEventListener('input', e => {
      searchQuery = e.target.value;
      paintStudents(container, students);
      // Mantener el foco en el input tras el re-render
      const newEl = container.querySelector('#adminSearch');
      if (newEl) {
        newEl.focus();
        // Restaurar la posición del cursor al final
        const len = newEl.value.length;
        newEl.setSelectionRange(len, len);
      }
    });
  }
  const clearEl = content.querySelector('#adminSearchClear');
  if (clearEl) {
    clearEl.addEventListener('click', () => {
      searchQuery = '';
      paintStudents(container, students);
    });
  }

  content.querySelectorAll('[data-view-uid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.viewUid;
      const stu = students.find(s => s.uid === uid);
      if (!stu) return;
      try {
        await state.viewAs(uid, stu.profile);
        router.go('#/dashboard');
      } catch (e) {
        alert('Error: ' + (e.message || e));
      }
    });
  });

  // Badge de alertas críticas → directo al Diagnóstico de ese alumno.
  content.querySelectorAll('[data-diag-uid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.diagUid;
      const stu = students.find(s => s.uid === uid);
      if (!stu) return;
      try {
        await state.viewAs(uid, stu.profile);
        router.go('#/diagnostico');
      } catch (e) {
        alert('Error: ' + (e.message || e));
      }
    });
  });

  // Cambio de nivel (Principiante / Intermedio / Avanzado / Sin asignar).
  content.querySelectorAll('[data-level-uid]').forEach(sel => {
    sel.addEventListener('change', async e => {
      const uid = sel.dataset.levelUid;
      const newLevel = e.target.value;
      const stu = students.find(s => s.uid === uid);
      if (!stu) return;
      try {
        await sync.updateProfile(uid, { level: newLevel });
        // Actualizar cache local del listado sin recargar
        stu.profile = { ...stu.profile, level: newLevel };
      } catch (err) {
        console.error('No se pudo actualizar el nivel:', err);
        alert('No se pudo guardar el nivel: ' + (err.message || err));
        // Revertir el select al valor anterior
        e.target.value = stu.profile?.level || '';
      }
    });
  });

  // Eliminar alumno (soft delete: marca profile.blocked).
  content.querySelectorAll('[data-pause-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const stu = students.find(s => s.uid === btn.dataset.pauseUid);
      if (stu) openPauseStudentModal(container, stu);
    });
  });
}

function escAttr(s) {
  return String(s == null ? '' : s).replace(/"/g, '&quot;');
}

// Valor por el que se ordena cada columna (null = sin dato, va al final).
const VALOR_ORDEN = {
  trades: s => metricasDe(s).counts.total,
  wr: s => metricasDe(s).counts.total ? metricasDe(s).wr : null,
  pnl: s => metricasDe(s).counts.total ? metricasDe(s).pnl : null,
  mes: s => metricasDe(s).mesN ? metricasDe(s).pnlMes : null,
  disc: s => disciplinaDe(s).score,
  bt: s => metricasDe(s).btN || null,
  act: s => metricasDe(s).ult || null,
};
// Al pulsar por primera vez: lo más útil arriba (lo peor de disciplina, los
// más parados en actividad, lo más alto en el resto).
const DIR_INICIAL = { disc: 1, act: 1, trades: -1, wr: -1, pnl: -1, mes: -1, bt: -1 };

function th(key, label, title) {
  const on = orden.key === key;
  const flecha = on ? (orden.dir === 1 ? '↑' : '↓') : '';
  return `<th><button type="button" class="th-sort${on ? ' on' : ''}" data-sort="${key}" title="${escAttr(title)} Pulsa para ordenar.">${label}${flecha ? ' ' + flecha : ''}</button></th>`;
}

const color = (v, bueno = 0) => v >= bueno ? 'var(--green)' : 'var(--red)';

function row(s) {
  const m = metricasDe(s);
  const disc = disciplinaDe(s);
  const n = m.counts.total;

  // WR por estrategia (solo las que tienen trades): en el tooltip de la cifra.
  const porEstrategia = SHEETS
    .map(sheet => {
      const sub = m.tr.filter(t => t.sheet === sheet);
      return sub.length ? `${STRATEGIES[sheet].label} ${winrate(sub).toFixed(0)}% (${sub.length})` : null;
    })
    .filter(Boolean).join(' · ');

  const isViewing = state.viewAsUid === s.uid;
  const trClass = isViewing ? ' style="background:var(--orange-bg);outline:2px solid var(--orange);outline-offset:-2px;"' : '';
  // Etiquetas de permisos junto al nombre (se cambian con el botón ⚙).
  const tags = [
    s.profile?.equipo === true ? '<span class="al-tag" title="Ve los datos de todos los alumnos, en solo lectura">Equipo</span>' : '',
    s.profile?.gestor === true ? '<span class="al-tag" title="Puede dar de alta alumnos">Crea alumnos</span>' : '',
    liqDe(s) ? '<span class="al-tag" title="Tiene la estrategia Liquidez activada">Liquidez</span>' : '',
    isViewing ? `<span class="al-tag al-tag-viendo">${ic('pin')} viendo</span>` : '',
  ].join('');

  const level = s.profile?.level || '';
  const NIVELES = { principiante: 'Principiante', intermedio: 'Intermedio', avanzado: 'Avanzado' };
  const levelSel = !esAdmin() ? `<span class="al-s">${NIVELES[level] || '—'}</span>` : `
    <select class="admin-level-select" data-level-uid="${s.uid}">
      <option value=""              ${level === ''              ? 'selected' : ''}>— Sin asignar —</option>
      <option value="principiante"  ${level === 'principiante'  ? 'selected' : ''}>Principiante</option>
      <option value="intermedio"    ${level === 'intermedio'    ? 'selected' : ''}>Intermedio</option>
      <option value="avanzado"      ${level === 'avanzado'      ? 'selected' : ''}>Avanzado</option>
    </select>
  `;

  const bt = haceCuanto(m.btUlt);
  const act = haceCuanto(m.ult);
  const slColor = m.streak >= 3 ? 'var(--red)' : 'var(--orange)';
  const nombre = s.profile.nombre || s.profile.email || '–';

  return `
    <tr${trClass}>
      <td>
        <div class="al-nombre">
          <span class="al-av">${avatarInner(s.profile, nombre)}</span>
          <div class="al-quien">
            <div class="al-linea"><strong>${escapeHtml(s.profile.nombre || '–')}</strong>${tags}</div>
            <div class="al-mail">${escapeHtml(s.profile.email || '')}</div>
          </div>
        </div>
      </td>
      <td>${levelSel}</td>
      <td>
        <div class="al-n">${n || '–'}</div>
        ${n ? `<div class="al-s">${m.counts.tp} TP · ${m.counts.sl} SL</div>` : ''}
      </td>
      <td>
        <div class="al-n" style="color:${n ? color(m.wr, 40) : 'var(--dim)'};"${porEstrategia ? ` title="${escAttr(porEstrategia)}"` : ''}>${n ? fmtPctNoSign(m.wr, 0) : '–'}</div>
      </td>
      <td>
        <div class="al-n" style="color:${n ? color(m.pnl) : 'var(--dim)'};">${n ? fmtPct(m.pnl, 1) : '–'}</div>
        ${n ? `<div class="al-s">real <span style="color:${color(m.pnlReal)};">${fmtPct(m.pnlReal, 1)}</span></div>` : ''}
      </td>
      <td><div class="al-n" style="color:${m.mesN ? color(m.pnlMes) : 'var(--dim)'};">${m.mesN ? fmtPct(m.pnlMes, 1) : '–'}</div></td>
      <td>
        ${disc.score == null
          ? `<span style="color:var(--dim);" title="${disc.faltaMarcar ? 'Faltan trades con plan y sensación apuntados' : 'Hacen falta 10 trades'}">–</span>`
          : `<button type="button" class="disc-pill disc-${disc.nivel.id}" data-disc-uid="${s.uid}" title="${disc.nivel.label} · pulsa para ver el desglose">${disc.score}</button>`}
      </td>
      <td>
        ${m.btN
          ? `<div class="al-n">${m.btN} <span class="al-wr" style="color:${color(m.btWr, 40)};">WR ${fmtPctNoSign(m.btWr, 0)}</span></div>
             <div class="al-s" title="Último backtest apuntado: ${escAttr(fechaLarga(m.btUlt))}">último ${bt.txt}</div>`
          : '<span style="color:var(--dim);">–</span>'}
      </td>
      <td><span class="al-act${act.dias >= 14 ? ' al-viejo' : ''}" title="${escAttr(fechaLarga(m.ult))}">${act.txt}</span></td>
      <td>
        <div class="al-alertas">
          ${m.alertas > 0
            ? `<button class="alert-count-badge" data-diag-uid="${s.uid}" title="${m.alertas} alerta${m.alertas > 1 ? 's' : ''} crítica${m.alertas > 1 ? 's' : ''} — ver diagnóstico de ${escAttr(nombre)}">${ic('aviso')} ${m.alertas}</button>`
            : ''}
          ${m.streak > 0 ? `<span class="al-sl" style="color:${slColor};border-color:${slColor};" title="${m.streak} SL seguidos ahora mismo">${m.streak} SL</span>` : ''}
          ${!m.alertas && !m.streak ? '<span style="color:var(--dim);">–</span>' : ''}
        </div>
      </td>
      <td style="text-align:right;white-space:nowrap;">
        ${isViewing
          ? '<span class="badge st-activa">' + ic('ojo') + ' viendo ahora</span>'
          : `<button class="btn primary" data-view-uid="${s.uid}" style="padding:6px 12px;font-size:11px;">Ver dashboard →</button>`
        }
        ${esAdmin() ? `<button class="btn al-icono" data-permisos-uid="${s.uid}" title="Permisos: crea alumnos, equipo y Liquidez">${ic('ajustes')}</button>
        <button class="btn al-icono" data-pause-uid="${s.uid}" title="Pausar acceso (no borra nada; se reactiva en Pausados)" style="color:var(--orange);">${ic('pausa')}</button>` : ''}
      </td>
    </tr>
  `;
}

// ── Permisos de un alumno ───────────────────────────────────────────────────
// Antes eran tres casillas en cada fila; se cambian poco y llenaban la tabla.
// Solo se guarda lo que cambia: así Liquidez sigue «de serie» (según sus
// trades) si no se toca.
function openPermisosModal(stu, repintar) {
  const liq = liqDe(stu);
  const nombre = stu.profile?.nombre || stu.profile?.email || '';
  const opcion = (id, label, desc, on) => `
    <label class="al-perm">
      <input type="checkbox" id="${id}" ${on ? 'checked' : ''}>
      <span><b>${label}</b><small>${desc}</small></span>
    </label>`;
  openModal({
    title: 'Permisos · ' + escapeHtml(nombre),
    body: `
      <div class="al-perms">
        ${opcion('permGestor', 'Crea alumnos', 'Puede dar de alta alumnos y ver el listado, sin ver sus resultados.', stu.profile?.gestor === true)}
        ${opcion('permEquipo', 'Equipo', 'Ve Mis Alumnos, Stats grupales y los datos de todos los alumnos (dashboard, trades, backtesting, cuentas, diario), en solo lectura.', stu.profile?.equipo === true)}
        ${opcion('permLiq', 'Estrategia Liquidez', 'De serie, solo si tiene trades de Liquidez. Desactivada, no la ve y sus trades de Liquidez no cuentan en sus resultados (no se borran).', liq)}
        <div id="permErr" class="auth-error" style="display:none;"></div>
      </div>`,
    actions: [
      { label: 'Cancelar', onClick: close => close() },
      {
        label: 'Guardar',
        variant: 'primary',
        onClick: async close => {
          const root = document.getElementById('modal-root');
          const v = id => root.querySelector('#' + id).checked;
          const patch = {};
          if (v('permGestor') !== (stu.profile?.gestor === true)) patch.gestor = v('permGestor');
          if (v('permEquipo') !== (stu.profile?.equipo === true)) patch.equipo = v('permEquipo');
          if (v('permLiq') !== liq) patch.liquidez = v('permLiq');
          if (!Object.keys(patch).length) { close(); return; }
          try {
            await sync.updateProfile(stu.uid, patch);
            stu.profile = { ...stu.profile, ...patch };
            if ('liquidez' in patch) {
              // Cambia qué trades cuentan: se recalcula todo lo del alumno.
              delete stu._disc; delete stu._m;
              resetGrupoCache();
              if (state.viewAsUid === stu.uid) state.viewAsProfile = stu.profile;
            }
            close();
            repintar();
          } catch (err) {
            console.error('No se pudieron guardar los permisos:', err);
            const e = root.querySelector('#permErr');
            e.textContent = '⚠ No se pudo guardar: ' + (err.message || err);
            e.style.display = 'flex';
          }
        },
      },
    ],
  });
}

// También lo usa la vista del gestor de alumnos (alumnos.js).
export function openCreateStudentModal(onCreated) {
  openModal({
    title: 'Crear nuevo alumno',
    body: `
      <div class="form" style="max-width:none;">
        <div class="form-field">
          <label class="form-label">Nombre completo</label>
          <input class="form-input" type="text" id="newName" placeholder="Juan Pérez" autocomplete="off">
        </div>
        <div class="form-field">
          <label class="form-label">Email <span class="required">*</span></label>
          <input class="form-input" type="email" id="newEmail" placeholder="alumno@email.com" autocomplete="off">
        </div>
        <!-- Repetir email y contraseña: el email de acceso no se puede editar
             después desde la app, así que se evita el error al crearlo.
             Se permite pegar: bloquearlo era un incordio y, en la práctica, el
             email llega copiado de un mensaje del alumno. -->
        <div class="form-field">
          <label class="form-label">Repite el email <span class="required">*</span></label>
          <input class="form-input" type="email" id="newEmail2" placeholder="alumno@email.com" autocomplete="off">
        </div>
        <div class="form-field">
          <label class="form-label">Contraseña temporal <span class="required">*</span></label>
          <input class="form-input" type="text" id="newPassword" placeholder="Mínimo 6 caracteres" autocomplete="off">
          <div style="font-size:10px;color:var(--muted);font-family:var(--mono);margin-top:4px;">El alumno podrá cambiarla desde su perfil.</div>
        </div>
        <div class="form-field">
          <label class="form-label">Repite la contraseña <span class="required">*</span></label>
          <input class="form-input" type="text" id="newPassword2" placeholder="Mínimo 6 caracteres" autocomplete="off">
        </div>
        <div id="createErr" class="auth-error" style="display:none;"></div>
      </div>
    `,
    actions: [
      { label: 'Cancelar', onClick: close => close() },
      {
        label: 'Crear alumno',
        variant: 'primary',
        onClick: async close => {
          const root = document.getElementById('modal-root');
          const nombre = root.querySelector('#newName').value.trim();
          const email = root.querySelector('#newEmail').value.trim();
          const password = root.querySelector('#newPassword').value;
          const errEl = root.querySelector('#createErr');
          errEl.style.display = 'none';

          if (!email || !password) { showErr(errEl, 'Email y contraseña obligatorios'); return; }
          if (password.length < 6) { showErr(errEl, 'La contraseña debe tener al menos 6 caracteres'); return; }
          const email2 = root.querySelector('#newEmail2').value.trim();
          const password2 = root.querySelector('#newPassword2').value;
          if (email.toLowerCase() !== email2.toLowerCase()) { showErr(errEl, 'Los dos emails no coinciden'); return; }
          if (password !== password2) { showErr(errEl, 'Las dos contraseñas no coinciden'); return; }

          try {
            await auth.createStudent(email, password, nombre || email.split('@')[0]);
            close();
            onCreated();
            // Modal de confirmación con credenciales
            openModal({
              title: 'Alumno creado',
              body: `
                <p style="margin-bottom:12px;">Las credenciales del alumno son:</p>
                <div style="background:var(--card2);padding:14px;border-radius:8px;font-family:var(--mono);font-size:13px;">
                  <div><strong>Email:</strong> ${escapeHtml(email)}</div>
                  <div style="margin-top:6px;"><strong>Contraseña:</strong> ${escapeHtml(password)}</div>
                </div>
                <p style="font-size:11px;color:var(--muted);font-family:var(--mono);margin-top:14px;">
                  Cópialas y pásaselas al alumno. Podrá cambiar la contraseña desde Ajustes.
                </p>
              `,
              actions: [{ label: 'Listo', variant: 'primary', onClick: c => c() }],
            });
          } catch (err) {
            showErr(errEl, authErrorMsg(err));
          }
        },
      },
    ],
  });
}

function showErr(el, msg) {
  el.textContent = '⚠ ' + msg;
  el.style.display = 'flex';
}

// ── Pausar / reactivar acceso ────────────────────────────────
// Para alumnos que dejan de pagar: no pueden entrar, pero no se borra nada.
function openPauseStudentModal(adminContainer, stu) {
  const nombre = stu.profile?.nombre || '';
  const email = stu.profile?.email || '';
  const tradeCount = stu.trades?.length || 0;
  openModal({
    title: ic('pausa') + ' Pausar acceso',
    body: `
      <div style="display:flex;flex-direction:column;gap:12px;white-space:normal;">
        <div style="font-size:13px;line-height:1.55;">
          <strong>${escapeHtml(nombre || email)}</strong> ${nombre ? `<span style="color:var(--muted);">(${escapeHtml(email)})</span>` : ''}
          no podrá entrar en la app hasta que lo reactives.
        </div>
        <div style="font-size:12px;color:var(--muted);font-family:var(--mono);line-height:1.6;">
          No se borra nada: sus ${tradeCount} trade${tradeCount === 1 ? '' : 's'}, cuentas y reflexiones se quedan tal cual.
          Pasa a la lista de <strong>Pausados</strong>, debajo, desde donde lo reactivas con un clic.
        </div>
        <div id="pauseErr" class="auth-error" style="display:none;"></div>
      </div>`,
    actions: [
      { label: 'Cancelar', onClick: close => close() },
      {
        label: ic('pausa') + ' Pausar',
        variant: 'danger',
        onClick: async close => {
          const errEl = document.getElementById('modal-root').querySelector('#pauseErr');
          try {
            // Si el admin está viendo a este alumno ahora mismo, salir primero.
            if (state.viewAsUid === stu.uid) await state.exitViewAs();
            await sync.blockStudent(stu.uid);
            close();
            cache = null;
            render(adminContainer);
          } catch (err) {
            console.error('No se pudo pausar al alumno:', err);
            errEl.textContent = '⚠ Error: ' + (err.message || String(err));
            errEl.style.display = 'flex';
          }
        },
      },
    ],
  });
}

// Eliminar DEFINITIVAMENTE a un alumno pausado: borra todos sus datos. Pide
// escribir su email. Después recuerda quitar su cuenta de acceso en la consola.
function openDeleteForeverModal(adminContainer, stu) {
  const nombre = stu.profile?.nombre || '';
  const email = stu.profile?.email || '';
  const nTrades = (stu.trades || []).length;
  openModal({
    title: ic('papelera') + ' Eliminar definitivamente',
    body: `
      <div style="display:flex;flex-direction:column;gap:12px;white-space:normal;">
        <div style="padding:12px 14px;background:var(--red-bg);border:1px solid rgba(255,71,87,0.4);border-radius:8px;font-size:13px;line-height:1.55;">
          Vas a borrar <strong>todos los datos</strong> de <strong>${escapeHtml(nombre || email)}</strong>
          ${nombre ? `<span style="color:var(--muted);">(${escapeHtml(email)})</span>` : ''}:
          sus ${nTrades} trade${nTrades === 1 ? '' : 's'}, backtests, cuentas, reflexiones, plan de trading y ajustes.
          <strong>No se puede deshacer.</strong>
        </div>
        <div style="font-size:12px;color:var(--muted);font-family:var(--mono);line-height:1.6;">
          Si quieres guardar una copia, cancela y haz antes un <strong>Backup</strong> (incluye a los pausados).
        </div>
        <div class="form-field">
          <label class="form-label">Escribe su email para confirmar</label>
          <input class="form-input" type="text" id="delForeverInp" placeholder="${escAttr(email)}" autocomplete="off">
        </div>
        <div id="delForeverErr" class="auth-error" style="display:none;"></div>
      </div>`,
    actions: [
      { label: 'Cancelar', onClick: close => close() },
      {
        label: ic('papelera') + ' Eliminar para siempre',
        variant: 'danger',
        onClick: async close => {
          const root = document.getElementById('modal-root');
          const errEl = root.querySelector('#delForeverErr');
          const typed = (root.querySelector('#delForeverInp').value || '').trim().toLowerCase();
          if (!email || typed !== email.trim().toLowerCase()) {
            errEl.textContent = '⚠ El email no coincide.';
            errEl.style.display = 'flex';
            return;
          }
          const btns = [...root.querySelectorAll('button')];
          btns.forEach(b => { b.disabled = true; });
          errEl.style.display = 'none';
          try {
            if (state.viewAsUid === stu.uid) await state.exitViewAs();
            await sync.deleteStudentCompletely(stu.uid);
            close();
            cache = null;
            render(adminContainer);
            const consola = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;
            openModal({
              title: 'Datos eliminados',
              body: `
                <div style="white-space:normal;font-size:13px;line-height:1.6;">
                  Se han borrado todos los datos de <strong>${escapeHtml(nombre || email)}</strong>.
                  <div style="margin-top:12px;padding:12px 14px;background:var(--orange-bg);border-radius:8px;">
                    <strong>Último paso:</strong> borra su cuenta de acceso (la app no puede hacerlo sola).<br>
                    Firebase → Authentication → busca <code>${escapeHtml(email)}</code> → ⋮ → <strong>Eliminar cuenta</strong>.<br>
                    <a href="${consola}" target="_blank" rel="noopener">Abrir Authentication en la consola ↗</a>
                  </div>
                  <div style="margin-top:10px;font-size:11px;color:var(--muted);font-family:var(--mono);">Mientras tanto no puede entrar: su cuenta está bloqueada y vacía.</div>
                </div>`,
              actions: [{ label: 'Entendido', variant: 'primary', onClick: c => c() }],
            });
          } catch (err) {
            console.error('No se pudo eliminar al alumno:', err);
            btns.forEach(b => { b.disabled = false; });
            errEl.textContent = '⚠ Error: ' + (err.message || String(err)) + ' (puede haberse borrado una parte: vuelve a intentarlo).';
            errEl.style.display = 'flex';
          }
        },
      },
    ],
  });
}

function paintPaused(container, paused) {
  const el = container.querySelector('#pausedContent');
  if (!el) return;
  if (!paused.length) { el.innerHTML = ''; return; }
  const fecha = ts => {
    const d = ts && typeof ts.toDate === 'function' ? ts.toDate() : null;
    return d ? d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '–';
  };
  const sorted = [...paused].sort((a, b) =>
    (a.profile?.nombre || a.profile?.email || '').localeCompare(b.profile?.nombre || b.profile?.email || '', 'es'));
  el.innerHTML = `
    <div class="section-title" style="margin-top:24px;">${ic('pausa')} Pausados (${paused.length})</div>
    <div class="card table-card">
      <div class="card-sub" style="margin-bottom:10px;">No pueden entrar en la app. Sus datos se conservan: al reactivarlos lo encuentran todo como lo dejaron.</div>
      <table class="data-table">
        <thead><tr><th>Nombre</th><th>Email</th><th>Pausado desde</th><th>Trades</th><th></th></tr></thead>
        <tbody>
          ${sorted.map(s => `
            <tr>
              <td><strong>${escapeHtml(s.profile?.nombre || '–')}</strong></td>
              <td style="font-family:var(--mono);font-size:11px;color:var(--muted);">${escapeHtml(s.profile?.email || '')}</td>
              <td style="font-family:var(--mono);font-size:11px;color:var(--muted);">${fecha(s.profile?.blockedAt)}</td>
              <td>${(s.trades || []).length}</td>
              <td style="text-align:right;white-space:nowrap;">
                <button class="btn primary" data-reactivar-uid="${s.uid}" style="padding:6px 12px;font-size:11px;">▶ Reactivar</button>
                <button class="btn" data-eliminar-uid="${s.uid}" title="Eliminar definitivamente (borra todos sus datos)" style="padding:6px 9px;font-size:12px;margin-left:6px;color:var(--red);">${ic('papelera')}</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  el.querySelectorAll('[data-eliminar-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const stu = paused.find(s => s.uid === btn.dataset.eliminarUid);
      if (stu) openDeleteForeverModal(container, stu);
    });
  });
  el.querySelectorAll('[data-reactivar-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const stu = paused.find(s => s.uid === btn.dataset.reactivarUid);
      if (!stu) return;
      openModal({
        title: '▶ Reactivar acceso',
        body: `<div style="white-space:normal;font-size:13px;line-height:1.55;"><strong>${escapeHtml(stu.profile?.nombre || stu.profile?.email || '')}</strong> podrá volver a entrar con su misma contraseña y verá todos sus datos como los dejó.</div>`,
        actions: [
          { label: 'Cancelar', onClick: c => c() },
          {
            label: '▶ Reactivar',
            variant: 'primary',
            onClick: async c => {
              try {
                await sync.unblockStudent(stu.uid);
                c();
                cache = null;
                render(container);
              } catch (err) {
                alert('No se pudo reactivar: ' + (err.message || err));
              }
            },
          },
        ],
      });
    });
  });
}

function openRestoreModal(adminContainer) {
  let loadedData = null;

  openModal({
    title: 'Restaurar desde backup',
    meta: 'Sube un archivo JSON generado por "Backup"',
    size: 'lg',
    body: `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="form-field">
          <label class="form-label">Archivo de backup (.json)</label>
          <input type="file" id="restoreFile" accept="application/json,.json" class="form-input" style="padding:8px;">
        </div>

        <div id="restoreSummary" style="display:none;background:var(--card2);padding:12px 14px;border-radius:8px;font-family:var(--mono);font-size:12px;line-height:1.6;border:1px solid var(--border);"></div>

        <div id="restoreMode" style="display:none;">
          <label class="form-label">Modo de restauración</label>
          <div style="display:flex;flex-direction:column;gap:8px;font-size:12px;">
            <label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer;">
              <input type="radio" name="restoreMode" value="merge" checked style="margin-top:3px;">
              <span><strong>Merge (recomendado)</strong> — añade y actualiza, no borra nada. Si un trade existe con el mismo ID, se sobreescribe con el del backup. Lo nuevo que haya se conserva.</span>
            </label>
            <label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer;">
              <input type="radio" name="restoreMode" value="replace" style="margin-top:3px;">
              <span style="color:var(--red);"><strong>Replace (peligroso)</strong> — borra TODOS los trades, cuentas, reflexiones y perfiles de cada alumno antes de restaurar. Pierdes cambios posteriores al backup.</span>
            </label>
          </div>
          <div id="restoreConfirm" style="display:none;margin-top:10px;padding:10px;background:var(--red-bg);border:1px solid rgba(255,71,87,0.4);border-radius:6px;">
            <label class="form-label" style="color:var(--red);">⚠ Confirma escribiendo <strong>REEMPLAZAR</strong></label>
            <input type="text" id="restoreConfirmInp" class="form-input" placeholder="REEMPLAZAR" autocomplete="off">
          </div>
        </div>

        <div id="restoreProgress" style="display:none;font-family:var(--mono);font-size:12px;color:var(--accent);padding:10px 12px;background:var(--card2);border-radius:6px;"></div>
        <div id="restoreErr" class="auth-error" style="display:none;"></div>
      </div>
    `,
    actions: [
      { label: 'Cancelar', onClick: close => close() },
      {
        label: 'Restaurar',
        variant: 'primary',
        onClick: close => runRestore(close),
      },
    ],
  });

  // Wire post-mount
  setTimeout(() => {
    const root = document.getElementById('modal-root');
    if (!root) return;

    const fileInp = root.querySelector('#restoreFile');
    const summaryEl = root.querySelector('#restoreSummary');
    const modeEl = root.querySelector('#restoreMode');
    const confirmEl = root.querySelector('#restoreConfirm');
    const errEl = root.querySelector('#restoreErr');

    function showErrModal(msg) {
      errEl.textContent = '⚠ ' + msg;
      errEl.style.display = 'flex';
    }
    function clearErr() { errEl.style.display = 'none'; errEl.textContent = ''; }

    fileInp.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      clearErr();
      try {
        loadedData = await parseBackupFile(file);
        const s = summarizeBackup(loadedData);
        summaryEl.style.display = 'block';
        summaryEl.innerHTML = `
          <strong>${new Date(s.exported_at).toLocaleString('es-ES')}</strong><br>
          ${s.students} alumnos · ${s.trades} trades · ${s.cuentas} cuentas · ${s.reflections} reflexiones · ${s.perfiles} perfiles<br>
          <span style="color:var(--muted);">Exportado por: ${escapeHtml(s.exported_by || 'desconocido')}</span>
        `;
        modeEl.style.display = 'block';
      } catch (err) {
        loadedData = null;
        summaryEl.style.display = 'none';
        modeEl.style.display = 'none';
        showErrModal(err.message || String(err));
      }
    });

    root.querySelectorAll('[name="restoreMode"]').forEach(r => {
      r.addEventListener('change', () => {
        const isReplace = root.querySelector('[name="restoreMode"]:checked')?.value === 'replace';
        confirmEl.style.display = isReplace ? 'block' : 'none';
      });
    });
  }, 0);

  async function runRestore(close) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const errEl = root.querySelector('#restoreErr');
    const progEl = root.querySelector('#restoreProgress');
    const showErrModal = (msg) => { errEl.textContent = '⚠ ' + msg; errEl.style.display = 'flex'; };

    if (!loadedData) { showErrModal('Selecciona un archivo de backup primero.'); return; }

    const mode = root.querySelector('[name="restoreMode"]:checked')?.value || 'merge';
    if (mode === 'replace') {
      const conf = root.querySelector('#restoreConfirmInp')?.value;
      if (conf !== 'REEMPLAZAR') {
        showErrModal('Para usar Replace, escribe "REEMPLAZAR" en el campo de confirmación.');
        return;
      }
    }

    errEl.style.display = 'none';
    progEl.style.display = 'block';
    progEl.style.color = 'var(--accent)';
    progEl.textContent = 'Iniciando…';

    // Deshabilitar inputs y botones mientras corre
    root.querySelectorAll('input, [data-action]').forEach(el => el.disabled = true);

    try {
      const stats = await restoreBackup(loadedData, mode, (i, total, label) => {
        progEl.textContent = `Restaurando ${i}/${total} · ${label}`;
      });
      progEl.style.color = 'var(--green)';
      progEl.innerHTML = `✓ Restaurados <strong>${stats.trades}</strong> trades, <strong>${stats.cuentas}</strong> cuentas, <strong>${stats.reflections}</strong> reflexiones y <strong>${stats.perfiles}</strong> perfiles (${stats.students} alumnos).<br><span style="color:var(--muted);">Pulsa "Cancelar" para cerrar.</span>`;
      // Invalidar cache de admin para forzar recarga al cerrar
      cache = null;
    } catch (err) {
      progEl.style.display = 'none';
      showErrModal('Error: ' + (err.message || String(err)));
      root.querySelectorAll('input, [data-action]').forEach(el => el.disabled = false);
    }
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
