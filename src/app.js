import * as remote from './shared.js';
const { shared } = remote;
import { ADMIN_PASSWORD } from './config.js';
import { STORAGE_KEY, SECTIONS, STATUS_LABELS, uid, validateCatalog, effectiveStatus, recordVote, transitionPoll, persist, restore, totalVotes, results } from './model.js';
import { chooseBackground, loadBackground } from './background.js';
import { openCropper } from './cropper.js';

const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const icons = {
  ballot: '<path d="m6 11-3 5v5h18v-5l-3-5M3 16h18M6 3h12v10H6zM9 8l2 2 4-4"/>',
  video: '<rect x="2" y="5" width="20" height="14" rx="2"/><path fill="currentColor" d="m10 9 5 3-5 3Z"/>',
  expand: '<path d="M4 10V4h6M14 4h6v6m0 4v6h-6M10 20H4v-6"/>',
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
let newResults = '';
let admin = false, loginError = '', toastTimer, editingFile = false;
const selections = new Map();
if (!shared) try { admin = sessionStorage.getItem('peripremios:admin') === 'yes'; } catch { /* La sesión sigue funcionando en memoria. */ }
const route = () => ['admin', 'resultados'].includes(location.hash.slice(2)) ? location.hash.slice(2) : 'encuestas';
const getStatus = poll => effectiveStatus(poll);
const publicPolls = () => state.polls.filter(poll => getStatus(poll) !== 'draft');
const badge = status => `<span class="badge badge-${status}"><i></i>${STATUS_LABELS[status]}</span>`;
const dateLabel = value => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
let section = SECTIONS[0];

function toast(message, error = false) {
  const node = document.querySelector('#toast');
  node.textContent = message; node.classList.add('visible'); node.classList.toggle('error', error);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('visible'), 5500);
}
let writing = false, refreshing = false;
async function commit(next) {
  if (!shared) { state = persist(storage, next); notice = ''; return; }
  if (writing) throw new Error('Espera a que termine el guardado.');
  writing = true;
  app.inert = true;
  try {
    state = await remote.saveCatalog(next, state.revision);
    notice = '';
  } finally { writing = false; app.inert = false; }
}
function latest() { return shared ? state : restore(storage, catalog); }

async function refresh(force = false) {
  if (!shared || !state || writing || refreshing || editor || editingFile ||
      document.hidden || document.querySelector('dialog[open]')) return;
  const previous = state;
  refreshing = true;
  try {
    const updated = await remote.readCatalog(force ? null : state.revision);
    if (previous !== state || writing || editor || editingFile || document.querySelector('dialog[open]')) return;
    if (notice) { notice = ''; document.querySelector('.error-banner')?.remove(); }
    if (!updated) return;
    const published = updated.polls.filter(p => p.status === 'published' &&
      !previous.polls.some(old => old.id === p.id && old.status === 'published'));
    state = updated;
    if (published.length) {
      newResults = published[0].category;
      toast('Nuevos resultados en ' + newResults + ' · ' + published[0].title);
      if (route() === 'resultados') { section = newResults; newResults = ''; }
    }
    const typing = document.activeElement?.id === 'poll-search';
    if (route() !== 'admin' || admin) render();
    if (typing) document.querySelector('#poll-search')?.focus({preventScroll:true});
  } catch (error) {
    if (error.auth && admin) {
      remote.clearSession(); admin = false;
      state = { ...state, polls: publicPolls() };
      loginError = 'La sesión caducó. Vuelve a iniciar sesión.';
      render();
    } else if (!notice) {
      notice = 'No se pudieron actualizar los datos. Reintentando…';
      toast(notice, true);
    }
  } finally { refreshing = false; }
}

async function vote(form) {
  const id = form.dataset.poll;
  const choice = new FormData(form).get('option');
  if (!shared) {
    await commit(recordVote(latest(), id, choice));
  } else {
    if (writing) return;
    writing = true;
    form.inert = true;
    try {
      await remote.castVote(id, choice, state.revision);
      state = { ...state, votes: { ...state.votes, [id]: choice } };
    } catch (error) {
      if (['duplicate_vote','catalog_changed','poll_closed'].includes(error.code)) {
        state = await remote.readCatalog(); render();
      }
      throw error;
    } finally { writing = false; form.inert = false; }
  }
  render(); toast('Voto guardado.');
}

function setAdmin(value) {
  admin = value;
  if (shared) return;
  try { value ? sessionStorage.setItem('peripremios:admin', 'yes') : sessionStorage.removeItem('peripremios:admin'); } catch { /* Sesión en memoria. */ }
}

const optionName = (poll, option) => option.text || `Opción ${poll.options.findIndex(o => o.id === option.id)+1}`;
function avatar(option, name) {
  return option.image ? `<img class="option-avatar" src="${escape(option.image)}" alt="${escape(name)}" loading="lazy">` : '';
}

function header() {
  const current = route();
  const eligible = publicPolls().filter(p => getStatus(p) === 'open' || state.votes[p.id]);
  const done = eligible.filter(p => state.votes[p.id]).length;
  return `<header class="site-header"><div class="header-inner">
    <a class="brand" href="#/encuestas" aria-label="Peripremios, inicio"><span>Peri<strong>Premios</strong></span></a>
    <nav class="main-nav" aria-label="Navegación principal">
      ${['encuestas','resultados'].map((tab,i) => `<button type="button" class="button nav-button" data-route="${tab}" ${current === tab ? 'aria-current="page"' : ''}>
        ${icon(i ? 'trophy' : 'ballot')}<span>${i ? 'Resultados' : 'Encuestas'}</span>${i && newResults ? '<i aria-hidden="true" class="new-results" title="Nuevos resultados"></i>' : ''}</button>`).join('')}
    </nav>
    <div class="progress"><div>Tus votos <strong>${done} / ${eligible.length}</strong></div><progress value="${done}" max="${eligible.length || 1}" aria-label="Categorías votadas"></progress></div>
  </div></header>`;
}

function localNotice() {
  return notice ? `<p class="error-banner" role="alert">${escape(notice)}</p>` : '';
}

function sectionButtons() {
  return `<div class="sections" role="group" aria-label="Sección">${SECTIONS.map((s,i) =>
    `<button class="button section-button" type="button" data-section="${s}" aria-pressed="${s === section}">${icon(i ? 'video' : 'people')}<span>${s}</span></button>`
  ).join('')}</div>`;
}

function pollCard(poll, index) {
  const status = getStatus(poll), voted = state.votes[poll.id];
  const selected = voted || selections.get(poll.id);
  const locked = status !== 'open' || !!voted;
  const illustrated = poll.options.some(o => o.image);
  return `<article class="poll-card theme-${poll.theme}" data-poll-card="${poll.id}">
    <div class="poll-heading"><span class="number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>
      <div><h2>${escape(poll.title)}</h2><p>${escape(poll.description)}</p></div>${badge(status)}</div>
    <form class="vote-form" data-poll="${poll.id}">
      <fieldset class="choices ${illustrated ? 'illustrated' : 'text-only'}" data-locked="${locked}">
        <legend class="sr-only">Elige tu favorito para ${escape(poll.title)}</legend>
        ${poll.options.map((option,i) => {
          const name = escape(optionName(poll, option));
          return `<div class="choice">
            <label class="nominee ${selected === option.id ? 'chosen' : ''}">
              <input type="radio" name="option" ${locked ? 'disabled' : ''} aria-label="${name}" value="${option.id}" ${selected === option.id ? 'checked' : ''} required>
              ${illustrated ? avatar(option, '') || `<span class="letter">${String.fromCharCode(65+i)}</span>` : ''}
              <span class="nominee-name"><span class="radio-mark" aria-hidden="true">${icon('check')}</span>${name}</span>
            </label>${zoomButton(poll,option)}
          </div>`;
        }).join('')}
      </fieldset>
      <div class="vote-footer">${poll.deadline ? `<small>${icon('clock')}Límite ${dateLabel(poll.deadline)}</small>` : ''}
        ${status === 'open' ? `<button type="submit" class="button button-vote" ${voted ? 'disabled' : ''}>${voted ? icon('check') + 'Tu voto está guardado' : '<span>Confirmar mi voto</span>' + icon('arrow')}</button>` :
          status === 'published' ? `<button type="button" class="button" data-route="resultados">Ver resultados ${icon('arrow')}</button>` :
          '<strong>Resultados aún no disponibles</strong>'}
      </div>
    </form>
  </article>`;
}

function zoomButton(poll, option) {
  if (!option.image) return '';
  return `<button class="zoom" type="button" data-zoom-poll="${poll.id}" data-zoom-option="${option.id}" aria-label="Ampliar imagen de ${escape(optionName(poll, option))}">${icon('expand')}</button>`;
}

function viewImage(button) {
  const poll = publicPolls().find(p => p.id === button.dataset.zoomPoll);
  const option = poll.options.find(o => o.id === button.dataset.zoomOption);
  const dialog = document.createElement('dialog');
  dialog.className = 'image-dialog';
  dialog.setAttribute('aria-label', optionName(poll,option));
  dialog.innerHTML = `<img src="${escape(option.image)}" alt="${escape(optionName(poll,option))}"><div><strong>${escape(optionName(poll,option))}</strong><button class="button button-small">Cerrar</button></div>`;
  dialog.addEventListener('click', e => {
    if (e.target === dialog || e.target.closest('button')) dialog.close();
  });
  dialog.addEventListener('close', () => { dialog.remove(); button.focus(); });
  document.body.append(dialog);
  dialog.showModal();
}

function pollsContent() {
  return `<section class="public-view"><h1 class="sr-only">Encuestas</h1>
    <div class="poll-toolbar">${sectionButtons()}
      <div class="filters"><label class="search-box">${icon('search')}<input id="poll-search" type="search" placeholder="Buscar encuesta" aria-label="Buscar categorías" value="${escape(search)}"></label>
      <select id="status-filter" aria-label="Filtrar por estado">${[['all','Todas'],['open','Abiertas'],['closed','Cerradas'],['published','Publicadas']].map(([id,name]) =>
        `<option value="${id}" ${filter === id ? 'selected' : ''}>${name}</option>`).join('')}</select></div>
    </div><div class="poll-grid" id="poll-grid">${filteredCards()}</div><p id="filter-count" class="sr-only" aria-live="polite"></p>
    </section>`;
}

function filteredCards() {
  const polls = publicPolls().filter(p => p.category === section);
  const matches = polls.filter(p => (filter === 'all' || getStatus(p) === filter) &&
    `${p.title} ${p.description}`.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')));
  return matches.map(p => pollCard(p, polls.indexOf(p))).join('') ||
    `<div class="empty-state"><h2>Sin encuestas en ${section}</h2>${polls.length ? '<button class="button" data-clear-filter>Quitar filtros</button>' : ''}</div>`;
}

function resultCard(poll) {
  const rows = results(poll), total = totalVotes(poll);
  return `<article class="result-card theme-${poll.theme}">
    <div class="poll-heading"><span class="number">${icon('trophy')}</span><div><h2>${escape(poll.title)}</h2>
    <p>${poll.demo ? 'Resultados de ejemplo' : shared ? 'Votos de la comunidad' : 'Recuento local'} · ${total} ${total === 1 ? 'voto' : 'votos'}</p></div>${badge('published')}</div>
    <div class="result-bars">${rows.map(option => {
      const name = escape(optionName(poll,option));
      return `<div class="result-row ${total && option.votes === rows[0].votes ? 'winner' : ''}">
        ${option.image ? `<div class="result-image">${avatar(option,name)}${zoomButton(poll,option)}</div>` : ''}
        <div class="bar-content">
          <div class="bar-label"><span>${name}</span><strong>${option.percent.toLocaleString('es',{maximumFractionDigits:1})}%</strong></div>
          <div class="bar-track" role="meter" aria-label="${name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${option.percent.toFixed(1)}"><span style="width:${option.percent}%"></span></div>
          <small>${option.votes} ${option.votes === 1 ? 'voto' : 'votos'}</small>
        </div></div>`;
    }).join('')}</div></article>`;
}

function resultsContent() {
  const published = state.polls.filter(p => p.category === section && getStatus(p) === 'published');
  return `<section class="public-view"><h1 class="sr-only">Resultados</h1><div class="poll-toolbar">${sectionButtons()}</div>
    <div class="poll-grid">${published.map(resultCard).join('') ||
      '<div class="empty-state">Aún no hay resultados publicados en esta sección.</div>'}
    </div></section>`;
}

function loginContent() {
  return `<section class="login-section"><form id="login-form" class="login-card"><span class="login-lock">${icon('lock')}</span><span class="eyebrow">DETRÁS DE LA CEREMONIA</span><h1>Administración</h1><p>Gestiona las encuestas y publica los resultados.</p>${shared ? '<label class="form-field">Correo del administrador<input name="email" type="email" autocomplete="username" required autofocus></label>' : ''}<label class="form-field">Contraseña de administrador<input name="password" type="password" autocomplete="current-password" required aria-describedby="login-help login-error" ${shared ? '' : 'autofocus'}></label><p id="login-error" class="field-error" role="alert">${escape(loginError)}</p><button type="submit" class="button button-full">Entrar al panel ${icon('arrow')}</button><p id="login-help" class="login-disclaimer">${shared ? 'Usa tu cuenta de administrador de PERIPREMIOS.' : 'Modo de prueba local.'}</p><a class="back-link" href="#/encuestas">← Volver a las encuestas</a></form></section>`;
}

// Los resultados del navegador antiguo no representan el recuento de la comunidad.
async function importDrafts(input) {
  const source = validateCatalog(input);
  await verifyImages(source);
  const polls = source.polls.filter(p => !state.polls.some(existing => p.id === existing.id))
    .map(p => ({ ...p, demo: false, status: 'draft', options: p.options.map(o => ({ ...o, votes: 0 })) }));
  const includeBackground = !state.background && source.background;
  if (!polls.length && !includeBackground) throw new Error('No hay encuestas ni fondo nuevos para importar.');
  if (!(await confirmAction('¿Importar la configuración?',
    `Se añadirán ${polls.length} borradores sin votos.${includeBackground ? ' También se aplicará el fondo.' : ''} Las encuestas existentes se conservan.`, 'Importar'))) return;
  await commit({ ...state, polls: [...state.polls, ...polls], background: state.background || source.background });
  render(); toast('Importación completada.');
}

function teamPanel() {
  if (!remote.team?.owner) return '';
  const { owner, members } = remote.team;
  return `<section class="team-panel" aria-labelledby="team-heading">
    <div class="team-heading"><h2 id="team-heading">Administradores</h2>
      <button class="button" data-new-admin>${icon('plus')} Añadir administrador</button></div>
    <p>Los administradores pueden gestionar las encuestas, publicar resultados y cambiar el fondo. Solo tú puedes dar y retirar acceso.</p>
    <ul><li><strong>${escape(owner)}</strong><span class="badge badge-published">Propietario</span></li>
    ${members.map(user => `<li><strong>${escape(user.email)}</strong>
      <button class="button button-small button-danger" data-revoke="${escape(user.id)}">Retirar acceso</button></li>`).join('')}</ul>
  </section>`;
}

function newAdminDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm-dialog team-dialog';
  dialog.setAttribute('aria-labelledby','team-title');
  dialog.innerHTML = `<form autocomplete="off">
    <h2 id="team-title">Añadir administrador</h2>
    <label class="form-field">Tipo de cuenta<select name="kind">
      <option value="create">Cuenta nueva</option><option value="add">Cuenta existente</option>
    </select></label>
    <label class="form-field">Correo electrónico<input type="email" maxlength="254" name="address" required autocomplete="off"></label>
    <div data-secret><label class="form-field">Contraseña inicial<input type="password" name="initial" required minlength="12" maxlength="72" autocomplete="new-password"></label>
      <label class="form-field">Repite la contraseña<input type="password" name="repeat" required minlength="12" maxlength="72" autocomplete="new-password"></label>
      <p>Usa entre 12 y 72 caracteres. Comparte la contraseña de forma privada y pide que la cambien al entrar. No se envía ningún correo.</p></div>
    <p data-existing hidden>La cuenta debe estar confirmada en Supabase. Mantendrá su contraseña actual.</p>
    <p role="alert" class="field-error"></p>
    <div class="dialog-actions"><button type="button" class="button button-light">Cancelar</button>
      <button type="submit" class="button">Dar acceso</button></div>
  </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const error = form.querySelector('[role=alert]');
  const { kind, initial, repeat, address } = form.elements;
  kind.onchange = () => {
    const existing = kind.value === 'add';
    form.querySelector('[data-secret]').hidden = existing;
    form.querySelector('[data-existing]').hidden = !existing;
    initial.disabled = repeat.disabled = existing;
    initial.value = repeat.value = error.textContent = '';
  };
  form.querySelector('[type=button]').onclick = () => dialog.close();
  dialog.onclose = () => { form.reset(); dialog.remove(); };
  dialog.oncancel = event => { if (form.inert) event.preventDefault(); };
  form.onsubmit = async event => {
    event.preventDefault();
    if (form.inert) return;
    const email = address.value.trim().toLowerCase();
    if (initial.value !== repeat.value) { error.textContent = 'Las contraseñas deben coincidir.'; return; }
    if (remote.team.owner.toLowerCase() === email || remote.team.members.some(m => m.email.toLowerCase() === email)) {
      error.textContent = 'Esta cuenta ya tiene acceso.'; return;
    }
    form.inert = true;
    try {
      await remote.manageUsers(kind.value, kind.value === 'add' ? { address: email } : { email, password: initial.value });
      dialog.close(); render(); toast('Acceso concedido a ' + email + '.');
    } catch (err) { error.textContent = err.message; }
    finally { form.inert = false; }
  };
  dialog.showModal();
}

function sharedTools() {
  let legacy = false;
  try { legacy = Boolean(storage?.getItem(STORAGE_KEY)); } catch { /* Sin copia anterior */ }
  return `${teamPanel()}<section class="data-panel"><div>${icon('lock')}<h2>Encuestas compartidas</h2>
    <p>Los cambios se guardan en Supabase. Al publicar, la comunidad verá los resultados en la web.</p>
    <small>La importación añade borradores sin votos. No modifica encuestas existentes.</small></div>
    <div class="data-actions">
      ${legacy ? '<button class="button" data-legacy>Recuperar encuestas locales</button>' : ''}
      <button class="button button-light" data-password>Cambiar contraseña</button>
      <button class="button button-light" data-export>Exportar JSON</button>
      <button class="button button-light" data-import>Importar JSON</button>
      <input id="import-file" hidden type="file" accept="application/json,.json" aria-label="Archivo JSON de encuestas">
    </div></section>`;
}

function passwordDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm-dialog';
  dialog.setAttribute('aria-labelledby', 'password-title');
  dialog.innerHTML = `<form><h2 id="password-title">Cambiar contraseña</h2>
    <label class="form-field">Nueva contraseña<input name="password" type="password" required minlength="12" autocomplete="new-password" placeholder="Al menos 12 caracteres"></label>
    <label class="form-field">Repite la contraseña<input name="repeat" type="password" required minlength="12" autocomplete="new-password"></label>
    <p class="field-error" role="alert"></p><div class="dialog-actions">
    <button type="button" class="button button-light">Cancelar</button><button class="button" type="submit">Guardar</button></div></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const message = form.querySelector('[role=alert]');
  form.querySelector('[type=button]').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.oncancel = event => { if (form.inert) event.preventDefault(); };
  form.onsubmit = async event => {
    event.preventDefault();
    if (form.password.value !== form.repeat.value) {
      message.textContent = 'Las dos contraseñas deben coincidir.';
      return;
    }
    form.inert = true;
    try {
      await remote.changePassword(form.password.value);
      dialog.close();
      toast('Contraseña actualizada.');
    } catch {
      message.textContent = 'No se pudo confirmar el cambio. Revisa la conexión y vuelve a iniciar sesión.';
    } finally { form.inert = false; }
  };
  dialog.showModal();
}

function adminContent() {
  if (!admin) return loginContent();
  if (editor) return editorContent();
  const counts = Object.keys(STATUS_LABELS).map(status => ({ status, count: state.polls.filter(p => getStatus(p) === status).length }));
  return `<section class="content-section admin-section"><div class="section-heading"><div><span class="eyebrow">EL CONTROL DE LA CEREMONIA</span><h1>Panel de encuestas</h1><p>Gestiona las encuestas de Comunidad y Contenido.</p></div><button class="button button-light" data-logout>Cerrar sesión ${icon('lock')}</button></div><div class="admin-stats">${counts.map(({ status, count }) => `<div><span>${STATUS_LABELS[status]}</span><strong>${count}</strong><i class="stat-dot ${status}"></i></div>`).join('')}</div>
    <div class="admin-toolbar"><h2>Todas las categorías <span>${state.polls.length}</span></h2><button class="button" data-new>${icon('plus')} Nueva encuesta</button></div>
    <div class="admin-polls">${state.polls.length ? state.polls.map(poll => { const status = getStatus(poll); return `<article class="admin-row"><div class="admin-row-icon theme-${poll.theme}">${icon('star')}</div><div class="admin-row-info"><h3>${escape(poll.title)}</h3><p>${escape(poll.category)} · ${poll.options.length} opciones${poll.deadline ? ` · ${dateLabel(poll.deadline)}` : ''}</p></div>${badge(status)}<div class="admin-row-actions"><button class="button button-small button-light" data-edit="${poll.id}">Editar</button>${['draft', 'closed'].includes(status) ? `<button class="button button-small" data-transition="open" data-id="${poll.id}">${status === 'draft' ? 'Abrir' : 'Reabrir'}</button>` : ''}${status === 'open' ? `<button class="button button-small" data-transition="close" data-id="${poll.id}">Cerrar</button>` : ''}${status === 'closed' ? `<button class="button button-small" data-transition="publish" data-id="${poll.id}">Publicar resultados</button>` : ''}<button class="button button-small button-danger" data-delete="${poll.id}">Eliminar</button></div></article>`; }).join('') : '<div class="empty-state"><h3>Tu primera categoría está por llegar</h3><p>Crea una encuesta para comenzar.</p></div>'}</div>
    <section class="data-panel background-panel">
      <div><h2>Fondo de la página</h2><p>Elige una imagen para el fondo de Encuestas y Resultados. Se admite JPG, PNG o WebP de hasta 12 MB.</p>
        <small>${shared ? 'El fondo se aplicará a toda la comunidad.' : 'Para compartir el fondo, exporta el catálogo y publícalo en GitHub Pages.'}</small></div>
      <div class="background-sample" aria-hidden="true"></div>
      <div class="data-actions">
        <button type="button" class="button" data-background-upload>${state.background ? 'Cambiar imagen' : 'Subir imagen'}</button>
        <input type="file" id="background-file" accept="image/jpeg,image/png,image/webp" aria-label="Imagen de fondo" hidden>
        ${state.background ? '<button type="button" class="button button-light" data-background-reset>Restaurar puntos</button>' : ''}
      </div>
    </section>
    ${shared ? sharedTools() : `<section class="data-panel"><div>${icon('lock')}<h2>Importar y exportar encuestas</h2><p>Los cambios viven en este navegador. Exporta el catálogo para guardarlo en <code>data/encuestas.json</code> y publicarlo con GitHub.</p><small>Las imágenes se incluyen en el JSON. Los votos exportados son solo los de este navegador.</small></div><div class="data-actions"><button class="button button-light" data-export>↓ Exportar JSON</button><button class="button button-light" data-import>↑ Importar JSON</button><button class="button button-light" data-reset>Cargar JSON del repositorio</button><input id="import-file" class="sr-only" type="file" accept="application/json,.json" aria-label="Archivo JSON de encuestas"></div></section>`}</section>`;
}

function editorContent() {
  const existing = !!editorSnapshot;
  const hasVotes = editor.hasVotes || totalVotes(editor) > 0;
  return `<section class="content-section editor-section"><button class="button button-small button-light" data-cancel-editor>← Volver al panel</button><div class="section-heading"><div><span class="eyebrow">ENCUESTAS</span><h1>${existing ? 'Edita tu' : 'Crea una'} <em>categoría.</em></h1><p>Dale nombre, elige a los nominados y prepara la votación.</p></div>${badge(getStatus(editor))}</div>
    <form id="editor-form"><div class="editor-layout"><div class="form-panel"><h2><span>01</span> La categoría</h2><label class="form-field">Título<input name="title" maxlength="100" required placeholder="Ej. El momento más épico" value="${escape(editor.title)}"></label><label class="form-field">Descripción<textarea name="description" maxlength="500" rows="3" placeholder="¿Qué celebra esta categoría?">${escape(editor.description)}</textarea></label><div class="field-grid"><label class="form-field">Sección<select name="category">${SECTIONS.map(name => `<option ${name === editor.category ? 'selected' : ''}>${name}</option>`).join('')}</select></label><label class="form-field">Color de la carta<select name="theme">${[['rose', 'Rosa vibrante'], ['violet', 'Cobrizo'], ['green', 'Naranja claro'], ['gold', 'Dorado legendario']].map(([value, label]) => `<option value="${value}" ${editor.theme === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div><label class="form-field">Fecha límite <span class="optional">(opcional · tu hora local)</span><input name="deadline" type="datetime-local" value="${toLocalInput(editor.deadline)}"></label><p class="field-help">Al llegar a la fecha, la encuesta se cierra automáticamente. Los resultados esperan a que tú los publiques.</p></div>
    <aside class="editor-tip">${icon('image')}<h3>Imágenes cuadradas</h3><p>Sube una imagen, arrástrala y ajusta el zoom. Usa la vista previa para comprobar el recorte antes de guardar.</p><div class="ratio-example"><span>1:1</span></div><p>Las opciones pueden tener texto, imagen o ambos.</p></aside></div>
    <div class="form-panel options-panel"><div class="options-heading"><h2><span>02</span> Los nominados</h2><span class="muted">Entre 2 y 12 opciones</span></div>${hasVotes ? '<p class="info-banner">Esta categoría ya tiene votos. Puedes editar sus textos e imágenes; para mantener los recuentos, las opciones existentes se conservan.</p>' : ''}<div id="editor-options">${editor.options.map((option, index) => `<div class="editor-option" data-option-row="${option.id}"><span class="option-position">${String(index + 1).padStart(2, '0')}</span><div class="option-image-control">${option.image ? `<img src="${escape(option.image)}" alt="Recorte de la opción ${index + 1}" width="80" height="80">` : `<span class="image-placeholder">${icon('image')}<small>1:1</small></span>`}<label class="button button-small button-light upload-button">${option.image ? 'Cambiar' : 'Imagen'}<input type="file" accept="image/png,image/jpeg,image/webp" data-upload="${option.id}" class="sr-only" aria-label="Subir imagen de opción ${index + 1}"></label>${option.image ? `<button type="button" class="remove-image" data-remove-image="${option.id}">Quitar imagen</button>` : ''}</div><label class="form-field option-text">Opción ${index + 1}<input name="option-${option.id}" maxlength="120" placeholder="Nombre del nominado (opcional si tiene imagen)" value="${escape(option.text)}" ${option.image ? '' : 'required'}></label><button type="button" class="icon-button remove-option" data-remove-option="${option.id}" aria-label="Eliminar opción ${index + 1}" ${hasVotes || editor.options.length <= 2 ? 'disabled' : ''}>×</button></div>`).join('')}</div><button type="button" class="button button-light" data-add-option ${hasVotes || editor.options.length >= 12 ? 'disabled' : ''}>${icon('plus')} Añadir opción</button></div>
    <p id="editor-error" class="field-error" role="alert"></p><div class="editor-footer"><p>${icon('lock')} ${shared ? 'Los cambios se guardarán para toda la comunidad.' : 'Se guarda en este navegador. Después puedes exportarla.'}</p><div><button type="button" class="button button-light" data-cancel-editor>Cancelar</button><button type="submit" class="button">${existing ? 'Guardar cambios' : 'Guardar borrador'} ${icon('check')}</button></div></div></form></section>`;
}

function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function render() {
  if (state.background) document.body.style.setProperty('--page-image', `url("${state.background}")`);
  else document.body.style.removeProperty('--page-image');
  document.body.classList.toggle('has-background', Boolean(state.background));
  const current = route();
  app.innerHTML = `${header()}<main id="main"><div class="main-container">${localNotice()}${current === 'admin' ? adminContent() : current === 'resultados' ? resultsContent() : pollsContent()}</div></main>`;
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
    dialog.innerHTML = `<span class="eyebrow">CONFIRMACIÓN</span><h2 id="confirm-title">${escape(title)}</h2><p>${escape(description)}</p><div class="dialog-actions"><button class="button button-light" data-no>Cancelar</button><button class="button" data-yes>${escape(label)}</button></div>`;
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
    if (shared) {
      const fields = new FormData(form);
      form.inert = true;
      try {
        state = await remote.signIn(fields.get('email').trim(), fields.get('password'));
        setAdmin(true); loginError = ''; render();
      } catch (error) {
        loginError = error.message;
        form.querySelector('#login-error').textContent = loginError;
      } finally { form.inert = false; }
      return;
    }
    if (new FormData(form).get('password') !== ADMIN_PASSWORD) { loginError = 'Esa contraseña no es correcta. Inténtalo de nuevo.'; document.querySelector('#login-error').textContent = loginError; form.password.focus(); return; }
    setAdmin(true); loginError = ''; render(); toast('Sesión iniciada.'); return;
  }
  if (form.matches('.vote-form')) {
    try { await vote(form); }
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
      await commit(next); section = checked.category; editor = null; editorSnapshot = null; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); toast('Categoría guardada. Ya puedes abrirla desde el panel.');
    } catch (error) { document.querySelector('#editor-error').textContent = error.message; }
  }
});

app.addEventListener('change', async event => {
  const target = event.target;
  if (target.matches('#status-filter')) { filter = target.value; render(); document.querySelector('#status-filter').focus(); return; }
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
  if (target.matches('#background-file') && target.files[0] && admin) {
    const upload = document.querySelector('[data-background-upload]');
    upload.disabled = true;
    try {
      const background = await chooseBackground(target.files[0]);
      if (!background || !admin || !target.isConnected) return;
      await commit({ ...latest(), background });
      render();
      toast('Fondo actualizado.');
    } catch (error) { toast(error.message, true); }
    finally { upload.disabled = false; target.value = ''; }
    return;
  }
  if (target.matches('#import-file') && target.files[0] && admin) {
    try {
      const file = target.files[0]; if (file.size > 8 * 1024 * 1024) throw new Error('El JSON debe pesar menos de 8 MB.');
      if (shared) { await importDrafts(JSON.parse(await file.text())); return; }
      const imported = validateCatalog(JSON.parse(await file.text()));
      await verifyImages(imported);
      if (!(await confirmAction('¿Reemplazar el catálogo local?', 'Se reemplazarán las categorías y los votos guardados en este navegador. Exporta una copia antes de continuar.', 'Importar catálogo'))) return;
      await commit({ ...imported, votes: {} }); selections.clear(); render(); toast('Catálogo importado. Los votos previos de este navegador se han restablecido.');
    } catch (error) { toast(error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message, true); }
    finally { target.value = ''; }
  }
});

async function verifyImages(input) {
  if (input.background) {
    const image = await loadBackground(input.background);
    if (Math.max(image.naturalWidth, image.naturalHeight) > 1920) throw new Error('La imagen de fondo del catálogo supera los 1920 píxeles.');
  }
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
    if (target.matches('[data-route]')) { location.hash = '#/' + target.dataset.route; return; }
    if (target.matches('[data-zoom-poll]')) { viewImage(target); return; }
    if (target.matches('[data-section]')) {
      section = target.dataset.section;
      filter = 'all'; search = ''; render();
      document.querySelector('[aria-pressed=true]').focus({preventScroll:true}); return;
    }
    if (target.matches('[data-clear-filter]')) { filter = 'all'; search = ''; render(); return; }
    if (!admin || writing) return;
    if (shared && remote.team?.owner && target.matches('[data-new-admin]')) {
      newAdminDialog(); return;
    }
    if (shared && remote.team?.owner && target.matches('[data-revoke]')) {
      const user = remote.team.members.find(m => m.id === target.dataset.revoke);
      if (!user || !await confirmAction('¿Retirar el acceso?', user.email + ' perderá el acceso al panel. Se conservarán su cuenta, las encuestas y los votos.', 'Retirar acceso')) return;
      writing = true;
      app.inert = true;
      try { await remote.manageUsers('remove', { member: user.id }); render(); toast('Acceso retirado.'); }
      finally { writing = false; app.inert = false; }
      return;
    }
    if (shared && target.matches('[data-password]')) { passwordDialog(); return; }
    if (shared && target.matches('[data-legacy]')) {
      await importDrafts(JSON.parse(storage.getItem(STORAGE_KEY))); return;
    }
    if (target.matches('[data-logout]')) {
      if (editor && !(await confirmAction('¿Salir sin guardar?', 'Los cambios del formulario se descartarán.', 'Cerrar sesión'))) return;
      if (shared) {
        remote.clearSession();
        state = { ...state, polls: publicPolls() };
      }
      editor = null; editorSnapshot = null; setAdmin(false); render(); toast('Sesión de administrador cerrada.'); return;
    }
    if (target.matches('[data-new]')) {
      editor = { id: uid(), title: '', description: '', category: section, theme: 'violet', deadline: null, status: 'draft', demo: false, options: [0, 1].map(() => ({ id: uid(), text: '', image: null, votes: 0 })) }; editorSnapshot = null; render(); document.querySelector('[name=title]').focus(); return;
    }
    if (target.matches('[data-edit]')) {
      state = latest(); editor = structuredClone(state.polls.find(p => p.id === target.dataset.edit)); editorSnapshot = JSON.stringify(editor); render(); document.querySelector('[name=title]').focus(); return;
    }
    if (target.matches('[data-cancel-editor]')) {
      if (!(await confirmAction('¿Volver al panel?', 'Los cambios que no hayas guardado se descartarán.', 'Volver al panel'))) return;
      editor = null; editorSnapshot = null; state = latest(); render(); return;
    }
    if (target.matches('[data-add-option]') && editor) { syncEditor(); if (editor.options.length < 12 && !editor.hasVotes && !totalVotes(editor)) { editor.options.push({ id: uid(), text: '', image: null, votes: 0 }); render(); document.querySelector('#editor-options .editor-option:last-child input[type=text], #editor-options .editor-option:last-child .option-text input')?.focus(); } return; }
    if (target.matches('[data-remove-option]') && editor) { syncEditor(); if (editor.options.length > 2 && !editor.hasVotes && !totalVotes(editor)) { editor.options = editor.options.filter(o => o.id !== target.dataset.removeOption); render(); } return; }
    if (target.matches('[data-remove-image]') && editor) { syncEditor(); editor.options.find(o => o.id === target.dataset.removeImage).image = null; render(); return; }
    if (target.matches('[data-transition]')) {
      const action = target.dataset.transition;
      if (action === 'publish' && !(await confirmAction('¿Publicar los resultados?', shared ? 'Toda la comunidad podrá ver el recuento en Resultados.' : 'Los resultados se publicarán en la vista local.', 'Publicar resultados'))) return;
      const fresh = latest(); await commit({ ...fresh, polls: fresh.polls.map(p => p.id === target.dataset.id ? transitionPoll(p, action) : p) }); render(); toast(action === 'publish' ? 'Resultados publicados.' : action === 'open' ? 'Votación abierta.' : 'Votación cerrada. Los resultados siguen pendientes de publicación.'); return;
    }
    if (target.matches('[data-delete]')) {
      if (!(await confirmAction('¿Eliminar esta categoría?', 'También se eliminarán sus opciones y votos. Esta acción no se puede deshacer.', 'Eliminar categoría'))) return;
      const fresh = latest(); const next = { ...fresh, polls: fresh.polls.filter(p => p.id !== target.dataset.delete), votes: { ...fresh.votes } }; delete next.votes[target.dataset.delete]; await commit(next); selections.delete(target.dataset.delete); render(); toast('Categoría eliminada.'); return;
    }
    if (target.matches('[data-background-upload]')) {
      document.querySelector('#background-file').click(); return;
    }
    if (target.matches('[data-background-reset]')) {
      await commit({ ...latest(), background: null }); render(); toast('Fondo de puntos restaurado.'); return;
    }
    if (target.matches('[data-export]')) {
      const fresh = latest();
      const blob = new Blob([JSON.stringify({ version: 1, revision: new Date().toISOString(), background: fresh.background, polls: fresh.polls }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'encuestas.json'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Catálogo exportado.'); return;
    }
    if (target.matches('[data-import]')) { document.querySelector('#import-file').click(); return; }
    if (target.matches('[data-reset]')) {
      if (!(await confirmAction('¿Cargar el catálogo del repositorio?', 'Se borrarán las encuestas y votos locales y se cargarán los datos del último despliegue. Exporta una copia primero.', 'Cargar catálogo'))) return;
      await commit({ ...structuredClone(catalog), votes: {} }); selections.clear(); render(); toast('Catálogo del repositorio cargado.');
    }
  } catch (error) { toast(error.message, true); }
});

// El atajo solo navega al panel. La sesión se comprueba al renderizarlo.
window.addEventListener('keydown', event => {
  if (!event.ctrlKey || event.key.toLowerCase() !== 'i' || event.altKey || event.shiftKey ||
      event.metaKey || event.repeat || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  location.hash = '#/admin';
});

let lastRoute = route();
window.addEventListener('hashchange', async () => {
  if (!state) return;
  if (editor && lastRoute === 'admin' && route() !== 'admin') {
    if (!(await confirmAction('¿Salir del formulario?', 'Los cambios que no hayas guardado se descartarán.', 'Salir del formulario'))) { history.replaceState(null, '', '#/admin'); return; }
    editor = null; editorSnapshot = null;
  }
  if (route() === 'resultados' && newResults) { section = newResults; newResults = ''; }
  if (lastRoute === 'admin') { filter = 'all'; search = ''; }
  lastRoute = route(); render(); window.scrollTo({ top: 0 });
  if (shared) refresh();
});
window.addEventListener('beforeunload', event => { if (editor) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('storage', event => {
  if (shared || event.key !== STORAGE_KEY) return;
  if (editor || document.querySelector('dialog[open]') || editingFile) { toast('Los datos han cambiado en otra pestaña. Se comprobarán antes de guardar.'); return; }
  try { state = latest(); render(); } catch (error) { toast(error.message, true); }
});

async function bootLocal() {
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
}

async function boot() {
  try {
    if (shared) {
      try { storage = window.localStorage; } catch { storage = null; }
      remote.initialize(storage);
      try { state = await remote.readCatalog(); }
      catch (error) {
        if (!error.auth || !remote.hasSession()) throw error;
        remote.clearSession();
        state = await remote.readCatalog();
      }
      admin = remote.hasSession();
      setInterval(() => refresh(), 15000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
      window.addEventListener('online', () => refresh(true));
    } else {
      await bootLocal();
    }
    if (!publicPolls().some(p => p.category === section) && publicPolls().length) section = publicPolls()[0].category;
    render();
    // Reevalúa los cierres por fecha sin interrumpir formularios o recortes.
    let statuses = state.polls.map(getStatus).join(',');
    setInterval(() => { const next = state.polls.map(getStatus).join(','); if (next !== statuses && !editor && !document.querySelector('dialog[open]')) { statuses = next; render(); } }, 15000);
  } catch (error) {
    app.innerHTML = `<main class="boot-error"><span>✧</span><h1>La ceremonia necesita un momento</h1><p>${escape(error.message)}</p><p>${shared ? 'Comprueba tu conexión y vuelve a intentarlo.' : 'Abre la web con npm run dev o desde GitHub Pages.'}</p><button class="button" onclick="location.reload()">Volver a intentarlo</button></main>`;
  }
}
boot();
