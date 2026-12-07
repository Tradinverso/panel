// Bloque "Firmas que usamos en Tradinverso" de la vista Cuentas: una rejilla de
// cuatro columnas en la que la destacada ocupa dos celdas. La destacada va
// primero; el resto, firmas y herramientas, en el orden de js/utils/firmas.js.
// Los datos están en js/utils/firmas.js.

import { ic } from './icons.js';
import { renderPills } from './pills.js';
import { firmasDe, mercadoLabel } from '../utils/firmas.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let filtro = 'all';          // 'all' | 'Futuros' | 'CFD' — propio del bloque
let irAlBloque = false;      // lo pide el botón "Prop firms" de la columna Hoy

// Botón "Prop firms": lleva a Cuentas y baja hasta el bloque.
export function irAFirmas() {
  const el = document.getElementById('firmas');
  if (el && location.hash.startsWith('#/cuentas') && !location.hash.startsWith('#/cuentas/')) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  irAlBloque = true;
  location.hash = '#/cuentas';
}

// Logo y nombre también llevan al enlace de la firma. Si tiene uno aparte para
// Futuros (`urlFuturos`), ese es el que vale con el filtro Futuros.
const urlDe = f => (filtro === 'Futuros' && f.urlFuturos) || f.url;
const enlace = (f, url = urlDe(f)) => `href="${esc(url)}" target="_blank" rel="noopener sponsored"`;
// Sin logo todavía: sus siglas sobre la baldosa (más pequeñas si son largas).
const siglasDe = f => f.siglas || f.nombre.slice(0, 2).toUpperCase();
const logoHtml = (f, lazy) => `<a class="firma-logo${f.lleno ? ' lleno' : ''}" ${enlace(f)} style="background:${f.fondo || '#fff'}" title="Ir a ${esc(f.nombre)}">${f.logo
  ? `<img src="${esc(f.logo)}" alt="${esc(f.nombre)}"${lazy ? ' loading="lazy"' : ''}>`
  : `<span class="firma-siglas${siglasDe(f).length > 2 ? ' largas' : ''}">${esc(siglasDe(f))}</span>`}</a>`;
const nombreHtml = f => `<a class="firma-name" ${enlace(f)}>${esc(f.nombre)}</a>`;

function codigosHtml(f) {
  // Sin código: se dice, para que la tarjeta no quede con un hueco.
  if (!f.codigos || !f.codigos.length) return f.destacada ? '' : `
    <div class="firma-codes"><div class="firma-code vacio">
      <span class="firma-code-l">Sin código</span>
      <span class="firma-code-v">Entra desde el enlace</span>
    </div></div>`;
  return `<div class="firma-codes">${f.codigos.map(c => `
    <button type="button" class="firma-code" data-copiar="${esc(c.codigo)}" title="Copiar el código">
      <span class="firma-code-l">Código${c.nota ? ` · ${esc(c.nota)}` : ''}</span>
      <span class="firma-code-v">${esc(c.codigo)}</span>
      <span class="firma-code-a">Copiar</span>
    </button>`).join('')}</div>`;
}

// Un botón; dos (CFDs y Futuros) si la firma tiene un enlace para cada mercado
// y no se está filtrando por uno de ellos.
function botonesHtml(f) {
  if (!f.urlFuturos || filtro !== 'all') return `<a class="btn firma-go" ${enlace(f)}>Ir a la web ${ic('enlace')}</a>`;
  return `<div class="firma-gos">
        <a class="btn firma-go" ${enlace(f, f.url)}>Web CFDs ${ic('enlace')}</a>
        <a class="btn firma-go" ${enlace(f, f.urlFuturos)}>Web Futuros ${ic('enlace')}</a>
      </div>`;
}

function tarjeta(f) {
  const tags = f.mercados.map(m => `<span class="firma-tag">${mercadoLabel(m)}</span>`).join('');
  if (f.destacada) return `
    <div class="firma destacada">
      ${logoHtml(f, false)}
      <div class="firma-id">
        ${f.insignia ? `<span class="firma-badge">${ic('ok')} ${esc(f.insignia)}</span>` : ''}
        ${nombreHtml(f)}
        <div class="firma-lema">${esc(f.lema || 'La que recomendamos')}</div>
        <div class="firma-tags">${tags}</div>
      </div>
      <div class="firma-side">
        ${codigosHtml(f)}
        <a class="btn primary firma-go" ${enlace(f)}>Ir a ${esc(f.nombre)} ${ic('enlace')}</a>
      </div>
    </div>`;
  return `
    <div class="firma">
      <div class="firma-top">
        ${logoHtml(f, true)}
        <div class="firma-id">
          ${nombreHtml(f)}
          <div class="firma-tags">${f.descripcion ? `<span class="firma-desc">${esc(f.descripcion)}</span>` : ''}${tags}</div>
        </div>
      </div>
      ${codigosHtml(f)}
      ${botonesHtml(f)}
    </div>`;
}

export function firmasHtml() {
  const lista = firmasDe(filtro);
  const orden = [...lista.filter(f => f.destacada), ...lista.filter(f => !f.destacada)];
  return `
    <section class="firmas" id="firmas">
      <div class="section-title-row">
        <div class="section-title" style="margin:0;">Firmas que usamos en Tradinverso</div>
        <div class="type-tabs" id="firmasTabs"></div>
      </div>
      ${lista.length ? `<div class="firmas-grid">${orden.map(tarjeta).join('')}</div>` : ''}
      ${lista.length ? '' : '<div class="empty">Ninguna firma en este mercado.</div>'}
      <p class="firmas-nota">Son enlaces de afiliado: a ti no te cuesta más y a nosotros nos ayuda.</p>
    </section>`;
}

// `repintar` vuelve a pintar la vista que contiene el bloque.
export function wireFirmas(container, repintar) {
  if (irAlBloque) {
    irAlBloque = false;
    // El router sube arriba al cambiar de vista y la vista puede repintarse al
    // llegar: se baja al bloque después, y otra vez por si algo lo ha movido.
    const bajar = () => document.getElementById('firmas')?.scrollIntoView({ block: 'start' });
    setTimeout(bajar, 60);
    setTimeout(bajar, 450);
  }
  const tabs = container.querySelector('#firmasTabs');
  if (tabs) {
    renderPills(tabs, {
      name: 'firmasMercado',
      options: [{ value: 'all', label: 'Todas' }, { value: 'Futuros', label: 'Futuros' }, { value: 'CFD', label: 'CFDs' }],
      value: filtro,
      onChange: v => {
        filtro = v;
        repintar();
        // El repintado devuelve el scroll arriba en algunas vistas: volver al bloque.
        document.getElementById('firmas')?.scrollIntoView({ block: 'nearest' });
      },
    });
  }
  container.querySelectorAll('[data-copiar]').forEach(b => {
    b.addEventListener('click', async () => {
      const a = b.querySelector('.firma-code-a');
      try {
        await navigator.clipboard.writeText(b.dataset.copiar);
        a.textContent = 'Copiado';
      } catch (e) {
        // Sin permiso de portapapeles: se deja el código seleccionado para copiarlo a mano.
        const r = document.createRange(); r.selectNodeContents(b.querySelector('.firma-code-v'));
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        a.textContent = 'Ctrl+C';
      }
      b.classList.add('ok');
      setTimeout(() => { a.textContent = 'Copiar'; b.classList.remove('ok'); }, 1800);
    });
  });
}
