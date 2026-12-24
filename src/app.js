import { ADMIN_PASSWORD } from './config.js';
import { STORAGE_KEY, STATUS_LABELS, uid, validateCatalog, effectiveStatus, recordVote, transitionPoll, persist, restore, totalVotes, results } from './model.js';
import { openCropper } from './cropper.js';

const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const icons = {
  crown: '<path d="m3 7 5 4 4-7 4 7 5-4-3 12H6L3 7Zm4 15h10"/>',
  star: '<path d="m12 2 3 6 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1 3-6Z"/>',
  trophy: '<path d="M7 3h10v7a5 5 0 0 1-10 0V3Zm0 2H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4m-5 3v6m-5 0h10"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m5 11v-3a6 6 0 0 0-4-6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  spark: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 17 5-5 4 4 4-7 5 7"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.star}</svg>`;
let catalog, state, storage, notice = '', filter = 'all', search = '', editor = null, editorSnapshot = null;
let admin = false, loginError = '', toastTimer, editingFile = false;
const selections = new Map();
try { admin = sessionStorage.getItem('peripremios:admin') === 'yes'; } catch { /* La sesión sigue funcionando en memoria. */ }
const route = () => ['admin', 'resultados'].includes(location.hash.slice(2)) ? location.hash.slice(2) : 'encuestas';
const getStatus = poll => effectiveStatus(poll);
const publicPolls = () => state.polls.filter(poll => getStatus(poll) !== 'draft');
const badge = status => `<span class="badge badge-${status}"><i></i>${STATUS_LABELS[status]}</span>`;
const dateLabel = value => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
const avatar = (option, index, large = false) => option.image
  ? `<img class="option-avatar ${large ? 'large' : ''}" src="${escape(option.image)}" alt="${escape(option.text || `Opción ${index + 1}`)}" loading="lazy" width="48" height="48">`
  : `<span class="option-avatar avatar-${index % 4} ${large ? 'large' : ''}" aria-hidden="true">${['✧', '♛', '✦', '❖'][index % 4]}</span>`;

function toast(message, error = false) {
  const node = document.querySelector('#toast');
  node.textContent = message; node.classList.add('visible'); node.classList.toggle('error', error);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('visible'), 5500);
}
function commit(next) { state = persist(storage, next); notice = ''; }
function latest() { return restore(storage, catalog); }
function setAdmin(value) {
  admin = value;
  try { value ? sessionStorage.setItem('peripremios:admin', 'yes') : sessionStorage.removeItem('peripremios:admin'); } catch { /* Sesión en memoria. */ }
}

function header() {
  const current = route();
  return `<header class="site-header"><div class="header-inner"><a class="brand" href="#/encuestas" aria-label="Peripremios, inicio"><span class="brand-emblem">${icon('crown')}</span><span>PERI<span class="brand-gold">PREMIOS</span><small>LOS PREMIOS DE LA COMUNIDAD</small></span></a>
    <nav class="main-nav" aria-label="Navegación principal"><a href="#/encuestas" ${current === 'encuestas' ? 'aria-current="page"' : ''}>${icon('star')}<span>Encuestas</span></a><a href="#/resultados" ${current === 'resultados' ? 'aria-current="page"' : ''}>${icon('trophy')}<span>Resultados</span></a><a href="#/admin" ${current === 'admin' ? 'aria-current="page"' : ''}>${icon('lock')}<span>Administración</span></a></nav>
    <label class="role-control">${icon(admin ? 'crown' : 'people')}<span class="sr-only">Seleccionar rol</span><select id="role-select" aria-label="Seleccionar rol"><option value="user" ${current !== 'admin' ? 'selected' : ''}>Comunidad</option><option value="admin" ${current === 'admin' ? 'selected' : ''}>Administrador</option></select></label></div></header>`;
}

function hero() {
  const count = state.polls.filter(p => getStatus(p) === 'open').length;
  return `<section class="hero"><div class="hero-inner"><div class="hero-copy"><span class="hero-eyebrow"><span></span> UNA COMUNIDAD. MIL MOMENTOS.</span><h1>Las leyendas<br>las eliges <em>tú.</em></h1><p>Los momentos épicos. Las personas inolvidables.<br class="desktop-break"> Juega tu mejor carta y corona a tus favoritos.</p><div class="hero-actions"><button type="button" class="button button-gold" data-scroll>Explorar categorías ${icon('arrow')}</button><a class="hero-link" href="#/resultados">Ver el salón de la fama <span aria-hidden="true">↗</span></a></div><div class="hero-footnote"><span class="live-dot"></span>${count} categorías abiertas <span class="hero-separator">/</span> Tu voto escribe la historia</div></div>
    <div class="hero-art" aria-hidden="true"><div class="magic-circle circle-one"></div><div class="magic-circle circle-two"></div><span class="floating-star star-one">✧</span><span class="floating-star star-two">✦</span><span class="floating-star star-three">✧</span><span class="art-word">PERI</span><div class="duel-card card-back-one"></div><div class="duel-card card-back-two"></div><div class="duel-card card-front"><span class="duel-card-top">LA COMUNIDAD ELIGE <span>✦</span></span><div class="card-crest"><span class="crest-outer"></span><span class="crest-inner"></span>${icon('crown')}</div><span class="duel-card-title">PERI<br><strong>PREMIOS</strong></span><span class="duel-card-rule"></span><span class="duel-card-caption">CADA LEYENDA EMPIEZA<br>CON UNA CARTA.</span><span class="duel-card-bottom">✧ <span>EL PODER DE TU VOTO</span> ✧</span></div><div class="edition-seal"><span>EL PODER ESTÁ</span>${icon('crown')}<span>EN TU COMUNIDAD</span></div></div></div><div class="hero-bottom-line"></div></section>
    <div class="manifesto"><span>HECHO POR LA COMUNIDAD</span><b>✦</b><span>UN VOTO, UNA LEYENDA</span><b>✦</b><span>CADA MOMENTO CUENTA</span><b>✦</b><span>QUE GANE LO ÉPICO</span></div>`;
}

function localNotice() {
  return `<div class="local-notice">${icon('people')}<span><strong>Tu comunidad, tus favoritos.</strong> Modo local: los votos se guardan solo en este navegador.</span><span class="local-label">SIN CUENTA · SIN PRISAS</span></div>${notice ? `<p class="error-banner" role="alert">${escape(notice)}</p>` : ''}`;
}

function pollCard(poll, index) {
  const status = getStatus(poll), voted = state.votes[poll.id];
  const disabled = status !== 'open' || !!voted;
  const selected = voted || selections.get(poll.id);
  return `<article class="poll-card theme-${poll.theme}" data-poll-card="${poll.id}"><div class="card-top"><span class="category-label">${icon(poll.category === 'Gaming' ? 'spark' : poll.category === 'Comunidad' ? 'people' : 'star')}${escape(poll.category)}</span><span class="card-number">${String(index + 1).padStart(2, '0')} /</span></div>
    <div class="card-heading"><h3>${escape(poll.title)}</h3>${icon('spark', 'card-spark')}</div><p class="card-description">${escape(poll.description)}</p>
    <div class="card-status">${badge(status)}<span>${poll.options.length} nominados</span></div>
    <form class="vote-form" data-poll="${poll.id}"><fieldset ${disabled ? 'disabled' : ''}><legend class="sr-only">Elige tu favorito para ${escape(poll.title)}</legend>${poll.options.map((option, i) => `<label class="nominee ${selected === option.id ? 'chosen' : ''}"><input type="radio" name="option" value="${escape(option.id)}" ${selected === option.id ? 'checked' : ''} required>${avatar(option, i)}<span class="nominee-name">${escape(option.text || `Opción ${i + 1}`)}</span><span class="radio-mark" aria-hidden="true">${icon('check')}</span></label>`).join('')}</fieldset>
    ${status === 'open' ? `<button type="submit" class="button button-vote ${voted ? 'voted' : ''}" ${voted ? 'disabled' : ''}>${voted ? `${icon('check')} Tu voto está guardado` : `Confirmar mi voto ${icon('arrow')}`}</button>` : `<a class="button button-light button-vote" href="#/resultados">${status === 'published' ? `${icon('trophy')} Descubrir resultados` : `${icon('lock')} Resultados aún no disponibles`}</a>`}</form>
    <div class="card-bottom">${icon(poll.deadline ? 'clock' : 'lock')}<span>${poll.deadline ? `Límite: ${dateLabel(poll.deadline)}` : voted ? 'Un voto por navegador y categoría' : poll.demo ? 'Categoría de ejemplo · Personalízala' : 'Tu elección cuenta'}</span></div></article>`;
}

function pollsContent() {
  const all = publicPolls();
  const voted = Object.keys(state.votes).filter(id => all.some(p => p.id === id)).length;
  return `<section class="content-section" id="categorias"><div class="section-heading"><div><span class="eyebrow">CADA CATEGORÍA, UNA NUEVA LEYENDA</span><h2>Elige a tus <em>favoritos.</em></h2><p>Ellos pusieron los momentos. Tú pones la corona.</p></div><div class="voting-progress">${icon('crown')}<span><strong>${voted} <span>/ ${all.filter(p => getStatus(p) === 'open' || state.votes[p.id]).length}</span></strong><small>categorías votadas</small></span></div></div>
    <div class="poll-toolbar"><div class="filter-group" aria-label="Filtrar encuestas">${[['all', 'Todas', all.length], ['open', 'Abiertas', all.filter(p => getStatus(p) === 'open').length], ['closed', 'Cerradas', all.filter(p => getStatus(p) === 'closed').length]].map(([value, label, count]) => `<button type="button" class="filter-button ${filter === value ? 'active' : ''}" data-filter="${value}" aria-pressed="${filter === value}">${label}<span>${count}</span></button>`).join('')}</div><label class="search-box">${icon('search')}<input id="poll-search" type="search" placeholder="Buscar una categoría…" aria-label="Buscar categorías" value="${escape(search)}"></label></div>
    <div class="poll-grid" id="poll-grid">${filteredCards()}</div><p id="filter-count" class="sr-only" aria-live="polite"></p>
    <div class="closing-note"><span>✧</span><div><h3>Los grandes momentos merecen una corona.</h3><p>Gracias por ser parte de la historia de esta comunidad.</p></div><span>✧</span></div></section>`;
}

function filteredCards() {
  const polls = publicPolls().filter(p => (filter === 'all' || getStatus(p) === filter) && `${p.title} ${p.description} ${p.category}`.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')));
  return polls.length ? polls.map(pollCard).join('') : `<div class="empty-state">${icon('search')}<h3>No hay categorías por aquí</h3><p>Prueba con otra búsqueda o vuelve a mostrar todas.</p><button class="button button-light" data-clear-filter>Mostrar todas</button></div>`;
}

function resultsContent() {
  const published = state.polls.filter(p => getStatus(p) === 'published');
  const pending = state.polls.filter(p => ['open', 'closed'].includes(getStatus(p)));
  return `<section class="content-section results-section"><div class="page-intro"><span class="eyebrow">EL SALÓN DE LA FAMA</span><div class="intro-icon">${icon('trophy')}</div><h1>Donde brillan las <em>leyendas.</em></h1><p>Cada voto cuenta una historia. Estas son las que ya tienen corona.</p></div>
    ${published.length ? `<div class="results-grid">${published.map(poll => {
      const rows = results(poll), total = totalVotes(poll), winners = total ? rows.filter(row => row.votes === rows[0].votes) : [];
      return `<article class="result-card theme-${poll.theme}"><div class="card-top"><span class="category-label">${icon('trophy')}${escape(poll.category)}</span>${badge('published')}</div><h2>${escape(poll.title)}</h2><p class="muted">${escape(poll.description)}</p>${total ? `<div class="winner"><span class="winner-crown">${icon('crown')}</span><div><span class="eyebrow">${winners.length > 1 ? 'CORONA COMPARTIDA' : 'LA COMUNIDAD HA ELEGIDO'}</span><h3>${winners.map(row => escape(row.text || 'Opción con imagen')).join(' · ')}</h3></div></div>` : '<p class="no-votes">Todavía no hay votos registrados para esta categoría.</p>'}<div class="result-bars">${rows.map((option, index) => `<div class="result-row">${avatar(option, index)}<div class="bar-content"><div class="bar-label"><span>${escape(option.text || `Opción ${index + 1}`)}</span><strong>${option.percent.toLocaleString('es', { maximumFractionDigits: 1 })}%</strong></div><div class="bar-track" role="meter" aria-label="${escape(option.text || `Opción ${index + 1}`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${option.percent.toFixed(1)}"><span style="width:${option.percent}%"></span></div><small>${option.votes} ${option.votes === 1 ? 'voto' : 'votos'}</small></div></div>`).join('')}</div><div class="result-footnote">${poll.demo ? 'Resultados de ejemplo' : 'Recuento de este navegador'} <span>${total} votos en total</span></div></article>`;
    }).join('')}</div>` : `<div class="empty-state">${icon('trophy')}<h2>La ceremonia todavía no ha empezado</h2><p>Los resultados aparecerán aquí cuando el administrador los publique.</p><a class="button" href="#/encuestas">Ir a las encuestas ${icon('arrow')}</a></div>`}
    ${pending.length ? `<section class="pending-results"><div><span class="pending-icon">${icon('lock')}</span><h2>La emoción continúa</h2><p>Resultados aún no disponibles. Estas categorías esperan su momento.</p></div><div class="pending-list">${pending.map(p => `<div><span>${escape(p.title)}</span>${badge(getStatus(p))}</div>`).join('')}</div></section>` : ''}</section>`;
}

function loginContent() {
  return `<section class="login-section"><div class="login-decoration" aria-hidden="true">✧</div><form id="login-form" class="login-card"><span class="login-lock">${icon('lock')}</span><span class="eyebrow">DETRÁS DE LA CEREMONIA</span><h1>El control de<br>la <em>baraja.</em></h1><p>Accede al panel para dar vida a las categorías y preparar la próxima leyenda.</p><label class="form-field">Contraseña de administrador<input name="password" type="password" autocomplete="current-password" required aria-describedby="login-help login-error" autofocus></label><p id="login-error" class="field-error" role="alert">${escape(loginError)}</p><button type="submit" class="button button-full">Entrar al panel ${icon('arrow')}</button><p id="login-help" class="login-disclaimer">Acceso de gestión local. Este bloqueo de interfaz no protege datos ni sincroniza los cambios con otros dispositivos.</p><a class="back-link" href="#/encuestas">← Volver a las encuestas</a></form></section>`;
}

function adminContent() {
  if (!admin) return loginContent();
  if (editor) return editorContent();
  const counts = Object.keys(STATUS_LABELS).map(status => ({ status, count: state.polls.filter(p => getStatus(p) === status).length }));
  return `<section class="content-section admin-section"><div class="section-heading"><div><span class="eyebrow">EL CONTROL DE LA CEREMONIA</span><h1>Tu mesa de <em>duelo.</em></h1><p>Crea las categorías. Abre las votaciones. Corona a las leyendas.</p></div><button class="button button-light" data-logout>Cerrar sesión ${icon('lock')}</button></div><div class="admin-stats">${counts.map(({ status, count }) => `<div><span>${STATUS_LABELS[status]}</span><strong>${count}</strong><i class="stat-dot ${status}"></i></div>`).join('')}</div>
    <div class="admin-toolbar"><h2>Todas las categorías <span>${state.polls.length}</span></h2><button class="button" data-new>${icon('plus')} Nueva encuesta</button></div>
    <div class="admin-polls">${state.polls.length ? state.polls.map(poll => { const status = getStatus(poll); return `<article class="admin-row"><div class="admin-row-icon theme-${poll.theme}">${icon('star')}</div><div class="admin-row-info"><h3>${escape(poll.title)}</h3><p>${escape(poll.category)} · ${poll.options.length} opciones${poll.deadline ? ` · ${dateLabel(poll.deadline)}` : ''}</p></div>${badge(status)}<div class="admin-row-actions"><button class="button button-small button-light" data-edit="${poll.id}">Editar</button>${['draft', 'closed'].includes(status) ? `<button class="button button-small" data-transition="open" data-id="${poll.id}">${status === 'draft' ? 'Abrir' : 'Reabrir'}</button>` : ''}${status === 'open' ? `<button class="button button-small" data-transition="close" data-id="${poll.id}">Cerrar</button>` : ''}${status === 'closed' ? `<button class="button button-small" data-transition="publish" data-id="${poll.id}">Publicar resultados</button>` : ''}<button class="button button-small button-danger" data-delete="${poll.id}">Eliminar</button></div></article>`; }).join('') : '<div class="empty-state"><h3>Tu primera categoría está por llegar</h3><p>Crea una encuesta para comenzar.</p></div>'}</div>
    <section class="data-panel"><div>${icon('lock')}<h2>Tu baraja, siempre a mano</h2><p>Los cambios viven en este navegador. Exporta el catálogo para guardarlo en <code>data/encuestas.json</code> y publicarlo con GitHub.</p><small>Las imágenes se incluyen en el JSON. Los votos exportados son solo los de este navegador.</small></div><div class="data-actions"><button class="button button-light" data-export>↓ Exportar JSON</button><button class="button button-light" data-import>↑ Importar JSON</button><button class="button button-light" data-reset>Cargar JSON del repositorio</button><input id="import-file" class="sr-only" type="file" accept="application/json,.json" aria-label="Archivo JSON de encuestas"></div></section></section>`;
}

function editorContent() {
  const existing = !!editorSnapshot;
  const hasVotes = totalVotes(editor) > 0;
  return `<section class="content-section editor-section"><button class="button button-small button-light" data-cancel-editor>← Volver al panel</button><div class="section-heading"><div><span class="eyebrow">UNA NUEVA CARTA EN LA MESA</span><h1>${existing ? 'Edita tu' : 'Crea una'} <em>categoría.</em></h1><p>Dale nombre, elige a los nominados y prepara la votación.</p></div>${badge(getStatus(editor))}</div>
    <form id="editor-form"><div class="editor-layout"><div class="form-panel"><h2><span>01</span> La categoría</h2><label class="form-field">Título<input name="title" maxlength="100" required placeholder="Ej. El momento más épico" value="${escape(editor.title)}"></label><label class="form-field">Descripción<textarea name="description" maxlength="500" rows="3" placeholder="¿Qué celebra esta categoría?">${escape(editor.description)}</textarea></label><div class="field-grid"><label class="form-field">Sección<input name="category" maxlength="40" value="${escape(editor.category)}" required></label><label class="form-field">Color de la carta<select name="theme">${[['rose', 'Rosa real'], ['violet', 'Violeta arcano'], ['green', 'Verde esmeralda'], ['gold', 'Dorado legendario']].map(([value, label]) => `<option value="${value}" ${editor.theme === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div><label class="form-field">Fecha límite <span class="optional">(opcional · tu hora local)</span><input name="deadline" type="datetime-local" value="${toLocalInput(editor.deadline)}"></label><p class="field-help">Al llegar a la fecha, la encuesta se cierra automáticamente. Los resultados esperan a que tú los publiques.</p></div>
    <aside class="editor-tip">${icon('crown')}<span class="eyebrow">EL ARTE DE NOMINAR</span><h3>Cada opción merece<br>su mejor carta.</h3><p>Añade texto, una imagen o ambos. Al subir una imagen podrás moverla y acercarla hasta encontrar el encuadre perfecto.</p><div class="ratio-example"><span>✧</span><small>1:1</small></div><p class="field-help">Todas las imágenes se guardan cuadradas, listas para brillar en las encuestas y los resultados.</p></aside></div>
    <div class="form-panel options-panel"><div class="options-heading"><h2><span>02</span> Los nominados</h2><span class="muted">Entre 2 y 12 opciones</span></div>${hasVotes ? '<p class="info-banner">Esta categoría ya tiene votos. Puedes editar sus textos e imágenes; para mantener los recuentos, las opciones existentes se conservan.</p>' : ''}<div id="editor-options">${editor.options.map((option, index) => `<div class="editor-option" data-option-row="${option.id}"><span class="option-position">${String(index + 1).padStart(2, '0')}</span><div class="option-image-control">${option.image ? `<img src="${escape(option.image)}" alt="Recorte de la opción ${index + 1}" width="80" height="80">` : `<span class="image-placeholder">${icon('image')}<small>1:1</small></span>`}<label class="button button-small button-light upload-button">${option.image ? 'Cambiar' : 'Imagen'}<input type="file" accept="image/png,image/jpeg,image/webp" data-upload="${option.id}" class="sr-only" aria-label="Subir imagen de opción ${index + 1}"></label>${option.image ? `<button type="button" class="remove-image" data-remove-image="${option.id}">Quitar imagen</button>` : ''}</div><label class="form-field option-text">Opción ${index + 1}<input name="option-${option.id}" maxlength="120" placeholder="Nombre del nominado (opcional si tiene imagen)" value="${escape(option.text)}" ${option.image ? '' : 'required'}></label><button type="button" class="icon-button remove-option" data-remove-option="${option.id}" aria-label="Eliminar opción ${index + 1}" ${hasVotes || editor.options.length <= 2 ? 'disabled' : ''}>×</button></div>`).join('')}</div><button type="button" class="button button-light" data-add-option ${hasVotes || editor.options.length >= 12 ? 'disabled' : ''}>${icon('plus')} Añadir opción</button></div>
    <p id="editor-error" class="field-error" role="alert"></p><div class="editor-footer"><p>${icon('lock')} Se guarda en este navegador. Después puedes exportarla.</p><div><button type="button" class="button button-light" data-cancel-editor>Cancelar</button><button type="submit" class="button">${existing ? 'Guardar cambios' : 'Guardar borrador'} ${icon('check')}</button></div></div></form></section>`;
}

function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function footer() {
  return `<footer class="site-footer"><a class="footer-brand" href="#/encuestas">${icon('crown')} PERIPREMIOS</a><p>Una comunidad que convierte momentos en leyendas.</p><span>HECHO CON PASIÓN <b>✦</b> JUGADO CON EL CORAZÓN</span></footer>`;
}

function render() {
  const current = route();
  app.innerHTML = `${header()}<main id="main">${current === 'encuestas' ? hero() : ''}<div class="main-container">${localNotice()}${current === 'admin' ? adminContent() : current === 'resultados' ? resultsContent() : pollsContent()}</div></main>${footer()}`;
}

function syncEditor() {
  const form = document.querySelector('#editor-form');
  if (!form || !editor) return;
  const fields = new FormData(form);
  for (const name of ['title', 'description', 'category', 'theme']) editor[name] = fields.get(name);
  const date = fields.get('deadline');
  editor.deadline = date ? new Date(date).toISOString() : null;
  for (const option of editor.options) option.text = fields.get(`option-${option.id}`) || '';
}

/** Confirmaciones accesibles para operaciones que reemplazan o eliminan datos. */
function confirmAction(title, description, label = 'Confirmar') {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog'); dialog.className = 'confirm-dialog';
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    dialog.innerHTML = `<span class="eyebrow">ANTES DE JUGAR ESTA CARTA</span><h2 id="confirm-title">${escape(title)}</h2><p>${escape(description)}</p><div class="dialog-actions"><button class="button button-light" data-no>Cancelar</button><button class="button" data-yes>${escape(label)}</button></div>`;
    document.body.append(dialog); const previous = document.activeElement;
    function finish(value) { dialog.close(); dialog.remove(); previous?.focus(); resolve(value); }
    dialog.querySelector('[data-no]').onclick = () => finish(false);
    dialog.querySelector('[data-yes]').onclick = () => finish(true);
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    dialog.showModal(); dialog.querySelector('[data-no]').focus();
  });
}

app.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  if (form.matches('#login-form')) {
    if (new FormData(form).get('password') !== ADMIN_PASSWORD) { loginError = 'Esa contraseña no es correcta. Inténtalo de nuevo.'; document.querySelector('#login-error').textContent = loginError; form.password.focus(); return; }
    setAdmin(true); loginError = ''; render(); toast('Bienvenido a la mesa de duelo.'); return;
  }
  if (form.matches('.vote-form')) {
    try { commit(recordVote(latest(), form.dataset.poll, new FormData(form).get('option'))); render(); toast('¡Carta jugada! Tu voto se ha guardado en este navegador.'); }
    catch (error) { toast(error.message, true); }
    return;
  }
  if (form.matches('#editor-form') && admin) {
    try {
      syncEditor();
      const fresh = latest();
      const original = fresh.polls.find(p => p.id === editor.id);
      if (editorSnapshot && JSON.stringify(original) !== editorSnapshot) throw new Error('Esta categoría cambió en otra pestaña. Copia tu texto y vuelve al panel antes de editarla.');
      const checked = validateCatalog({ version: 1, polls: [editor] }).polls[0];
      const next = { ...fresh, polls: original ? fresh.polls.map(p => p.id === checked.id ? checked : p) : [...fresh.polls, checked] };
      if (next.polls.length > 100) throw new Error('El máximo es de 100 encuestas.');
      commit(next); editor = null; editorSnapshot = null; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); toast('Categoría guardada. Ya puedes abrirla desde el panel.');
    } catch (error) { document.querySelector('#editor-error').textContent = error.message; }
  }
});

app.addEventListener('change', async event => {
  const target = event.target;
  if (target.matches('#role-select')) { location.hash = target.value === 'admin' ? '#/admin' : '#/encuestas'; return; }
  if (target.matches('.vote-form input[type=radio]')) {
    const form = target.closest('form'); selections.set(form.dataset.poll, target.value);
    form.querySelectorAll('.nominee').forEach(label => label.classList.toggle('chosen', label.querySelector('input').checked));
  }
  if (target.matches('[data-upload]') && target.files[0] && admin && editor) {
    try {
      syncEditor(); editingFile = true;
      const image = await openCropper(target.files[0]);
      if (image && editor) { editor.options.find(option => option.id === target.dataset.upload).image = image; render(); toast('Recorte 1:1 aplicado. Guarda la categoría para conservarlo.'); }
    } catch (error) { toast(error.message, true); }
    finally { editingFile = false; target.value = ''; }
  }
  if (target.matches('#import-file') && target.files[0] && admin) {
    try {
      const file = target.files[0]; if (file.size > 8 * 1024 * 1024) throw new Error('El JSON debe pesar menos de 8 MB.');
      const imported = validateCatalog(JSON.parse(await file.text()));
      await verifyImages(imported);
      if (!(await confirmAction('¿Reemplazar el catálogo local?', 'Se reemplazarán las categorías y los votos guardados en este navegador. Exporta una copia antes de continuar.', 'Importar catálogo'))) return;
      commit({ ...imported, votes: {} }); selections.clear(); render(); toast('Catálogo importado. Los votos previos de este navegador se han restablecido.');
    } catch (error) { toast(error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message, true); }
    finally { target.value = ''; }
  }
});

async function verifyImages(input) {
  for (const poll of input.polls) for (const option of poll.options) {
    if (!option.image) continue;
    const image = new Image(); image.src = option.image;
    try { await image.decode(); } catch { throw new Error('El catálogo contiene una imagen dañada.'); }
    if (image.naturalWidth !== image.naturalHeight || image.naturalWidth > 512) throw new Error('Las imágenes importadas deben ser cuadradas y no superar 512 × 512 px. Usa el recortador.');
  }
}

app.addEventListener('input', event => {
  if (event.target.matches('#poll-search')) {
    search = event.target.value; document.querySelector('#poll-grid').innerHTML = filteredCards();
    document.querySelector('#filter-count').textContent = `${document.querySelectorAll('[data-poll-card]').length} categorías encontradas.`;
  }
});

app.addEventListener('click', async event => {
  const target = event.target.closest('button, [data-scroll]'); if (!target) return;
  try {
    if (target.matches('[data-scroll]')) { document.querySelector('#categorias').scrollIntoView({ behavior: 'smooth' }); return; }
    if (target.matches('[data-filter]')) { filter = target.dataset.filter; render(); document.querySelector(`[data-filter="${filter}"]`).focus(); return; }
    if (target.matches('[data-clear-filter]')) { filter = 'all'; search = ''; render(); return; }
    if (!admin) return;
    if (target.matches('[data-logout]')) {
      if (editor && !(await confirmAction('¿Salir sin guardar?', 'Los cambios del formulario se descartarán.', 'Cerrar sesión'))) return;
      editor = null; editorSnapshot = null; setAdmin(false); render(); toast('Sesión de administrador cerrada.'); return;
    }
    if (target.matches('[data-new]')) {
      editor = { id: uid(), title: '', description: '', category: 'Comunidad', theme: 'violet', deadline: null, status: 'draft', demo: false, options: [0, 1].map(() => ({ id: uid(), text: '', image: null, votes: 0 })) }; editorSnapshot = null; render(); document.querySelector('[name=title]').focus(); return;
    }
    if (target.matches('[data-edit]')) {
      state = latest(); editor = structuredClone(state.polls.find(p => p.id === target.dataset.edit)); editorSnapshot = JSON.stringify(editor); render(); document.querySelector('[name=title]').focus(); return;
    }
    if (target.matches('[data-cancel-editor]')) {
      if (!(await confirmAction('¿Volver al panel?', 'Los cambios que no hayas guardado se descartarán.', 'Volver al panel'))) return;
      editor = null; editorSnapshot = null; state = latest(); render(); return;
    }
    if (target.matches('[data-add-option]') && editor) { syncEditor(); if (editor.options.length < 12 && !totalVotes(editor)) { editor.options.push({ id: uid(), text: '', image: null, votes: 0 }); render(); document.querySelector('#editor-options .editor-option:last-child input[type=text], #editor-options .editor-option:last-child .option-text input')?.focus(); } return; }
    if (target.matches('[data-remove-option]') && editor) { syncEditor(); if (editor.options.length > 2 && !totalVotes(editor)) { editor.options = editor.options.filter(o => o.id !== target.dataset.removeOption); render(); } return; }
    if (target.matches('[data-remove-image]') && editor) { syncEditor(); editor.options.find(o => o.id === target.dataset.removeImage).image = null; render(); return; }
    if (target.matches('[data-transition]')) {
      const action = target.dataset.transition;
      if (action === 'publish' && !(await confirmAction('¿Abrimos el salón de la fama?', 'Los resultados de esta categoría serán visibles en la sección Resultados de este navegador.', 'Publicar resultados'))) return;
      const fresh = latest(); commit({ ...fresh, polls: fresh.polls.map(p => p.id === target.dataset.id ? transitionPoll(p, action) : p) }); render(); toast(action === 'publish' ? 'Resultados publicados en este navegador.' : action === 'open' ? 'Votación abierta.' : 'Votación cerrada. Los resultados siguen pendientes de publicación.'); return;
    }
    if (target.matches('[data-delete]')) {
      if (!(await confirmAction('¿Eliminar esta categoría?', 'También se eliminarán sus opciones y votos locales. Esta acción no se puede deshacer.', 'Eliminar categoría'))) return;
      const fresh = latest(); const next = { ...fresh, polls: fresh.polls.filter(p => p.id !== target.dataset.delete), votes: { ...fresh.votes } }; delete next.votes[target.dataset.delete]; commit(next); selections.delete(target.dataset.delete); render(); toast('Categoría eliminada.'); return;
    }
    if (target.matches('[data-export]')) {
      const fresh = latest();
      const blob = new Blob([JSON.stringify({ version: 1, revision: new Date().toISOString(), polls: fresh.polls }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'encuestas.json'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Catálogo exportado con los recuentos de este navegador.'); return;
    }
    if (target.matches('[data-import]')) { document.querySelector('#import-file').click(); return; }
    if (target.matches('[data-reset]')) {
      if (!(await confirmAction('¿Cargar el catálogo del repositorio?', 'Se borrarán las encuestas y votos locales y se cargarán los datos del último despliegue. Exporta una copia primero.', 'Cargar catálogo'))) return;
      commit({ ...structuredClone(catalog), votes: {} }); selections.clear(); render(); toast('Catálogo del repositorio cargado.');
    }
  } catch (error) { toast(error.message, true); }
});

let lastRoute = route();
window.addEventListener('hashchange', async () => {
  if (editor && lastRoute === 'admin' && route() !== 'admin') {
    if (!(await confirmAction('¿Salir del formulario?', 'Los cambios que no hayas guardado se descartarán.', 'Salir del formulario'))) { history.replaceState(null, '', '#/admin'); return; }
    editor = null; editorSnapshot = null;
  }
  lastRoute = route(); render(); window.scrollTo({ top: 0 });
});
window.addEventListener('beforeunload', event => { if (editor) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return;
  if (editor || document.querySelector('dialog[open]') || editingFile) { toast('Los datos han cambiado en otra pestaña. Se comprobarán antes de guardar.'); return; }
  try { state = latest(); render(); } catch (error) { toast(error.message, true); }
});

async function boot() {
  try {
    const response = await fetch(new URL('../data/encuestas.json', import.meta.url), { cache: 'no-cache' });
    if (!response.ok) throw new Error('No se pudo cargar el catálogo de encuestas.');
    catalog = validateCatalog(await response.json()); await verifyImages(catalog);
    try {
      storage = window.localStorage; state = restore(storage, catalog);
    } catch {
      // Conserva los datos originales: no sobrescribe un catálogo local dañado.
      state = { ...structuredClone(catalog), votes: {} };
      notice = 'No se puede leer el almacenamiento local. Exporta cualquier copia disponible antes de reemplazar los datos desde el panel.';
      if (!storage) storage = { getItem: () => null, setItem: () => { throw new Error('Almacenamiento bloqueado'); } };
    }
    render();
    // Reevalúa los cierres por fecha sin interrumpir formularios o recortes.
    let statuses = state.polls.map(getStatus).join(',');
    setInterval(() => { const next = state.polls.map(getStatus).join(','); if (next !== statuses && !editor && !document.querySelector('dialog[open]')) { statuses = next; render(); } }, 15000);
  } catch (error) {
    app.innerHTML = `<main class="boot-error"><span>✧</span><h1>La ceremonia necesita un momento</h1><p>${escape(error.message)}</p><p>Abre la web con <code>npm run dev</code> o desde GitHub Pages. No funciona mediante file://.</p><button class="button" onclick="location.reload()">Volver a intentarlo</button></main>`;
  }
}
boot();
