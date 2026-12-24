export const STORAGE_KEY = 'peripremios:v1';
export const STATUS_LABELS = { draft: 'Borrador', open: 'Abierta', closed: 'Cerrada', published: 'Resultados publicados' };
export const THEMES = ['rose', 'violet', 'green', 'gold'];
export const SECTIONS = ['Comunidad', 'Contenido'];
// Los catálogos originales admitían secciones de texto libre.
export function sectionFor(category) {
  const name = cleanText(category || 'Comunidad', 40, 'Sección');
  return /^(contenido|gaming|momentos|clips?|videos?|vídeos?|directos?)$/i.test(name) ? 'Contenido' : 'Comunidad';
}
export const isSample = image => /^\.\/src\/art\/(0[1-9]|1[0-6])\.webp$/.test(image);
export const uid = () => globalThis.crypto.randomUUID();
const fail = message => { throw new Error(message); };
const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value);
const cleanText = (value, max, label) => {
  if (typeof value !== 'string' || value.trim().length > max) fail(`${label}: texto no válido (máximo ${max} caracteres).`);
  return value.trim();
};

/** Valida también los datos importados: nunca se confía en el JSON o localStorage. */
export function validateCatalog(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.polls) || input.polls.length > 100) fail('El archivo debe tener version: 1 y un máximo de 100 encuestas.');
  const background = input.background ?? null;
  if (background !== null && (typeof background !== 'string' || background.length > 950000 ||
      !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(background))) {
    fail('El fondo del catálogo no es válido. Sube la imagen desde el panel.');
  }
  const ids = new Set();
  const polls = input.polls.map(poll => {
    if (!poll || !safeId(poll.id) || ids.has(poll.id)) fail('Identificadores de encuesta no válidos o repetidos.');
    ids.add(poll.id);
    const title = cleanText(poll.title, 100, 'Título');
    if (!title) fail('Cada encuesta necesita un título.');
    if (!Object.hasOwn(STATUS_LABELS, poll.status)) fail('Estado de encuesta no válido.');
    if (!Array.isArray(poll.options) || poll.options.length < 2 || poll.options.length > 12) fail('Cada encuesta necesita entre 2 y 12 opciones.');
    let deadline = poll.deadline || null;
    if (deadline && (typeof deadline !== 'string' || !Number.isFinite(Date.parse(deadline)))) fail('Fecha límite no válida.');
    if (deadline) deadline = new Date(deadline).toISOString();
    const optionIds = new Set();
    const options = poll.options.map(option => {
      if (!option || !safeId(option.id) || optionIds.has(option.id)) fail('Identificadores de opción no válidos o repetidos.');
      optionIds.add(option.id);
      const text = cleanText(option.text || '', 120, 'Opción');
      const image = option.image || null;
      if (image && (typeof image !== 'string' || image.length > 400000 || !(isSample(image) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)))) fail('Imagen no válida. Usa el recortador para generar imágenes locales.');
      if (!text && !image) fail('Cada opción necesita texto o una imagen.');
      const votes = option.votes ?? 0;
      if (!Number.isSafeInteger(votes) || votes < 0 || votes > 1000000000) fail('Recuento de votos no válido.');
      return { id: option.id, text, image, votes };
    });
    return { id: poll.id, title, description: cleanText(poll.description || '', 500, 'Descripción'), category: sectionFor(poll.category), theme: THEMES.includes(poll.theme) ? poll.theme : 'violet', status: poll.status, deadline, demo: poll.demo === true, options };
  });
  return { version: 1, revision: typeof input.revision === 'string' ? input.revision.slice(0, 100) : 'importado', background, polls };
}

export function effectiveStatus(poll, now = Date.now()) {
  return poll.status === 'open' && poll.deadline && Date.parse(poll.deadline) <= now ? 'closed' : poll.status;
}

export function recordVote(state, pollId, optionId, now = Date.now()) {
  const next = structuredClone(state);
  const poll = next.polls.find(item => item.id === pollId);
  if (!poll || effectiveStatus(poll, now) !== 'open') fail('Esta votación ya no está abierta.');
  if (Object.hasOwn(next.votes, pollId)) fail('Ya has votado en esta encuesta desde este navegador.');
  const option = poll.options.find(item => item.id === optionId);
  if (!option) fail('Selecciona una opción válida.');
  option.votes += 1;
  next.votes[pollId] = optionId;
  return next;
}

export function transitionPoll(poll, action, now = Date.now()) {
  const status = effectiveStatus(poll, now);
  if (action === 'publish' && status !== 'closed') fail('Cierra la encuesta antes de publicar sus resultados.');
  if (action === 'close' && status !== 'open') fail('Solo se pueden cerrar encuestas abiertas.');
  if (action === 'open' && !['draft', 'closed'].includes(status)) fail('Esta encuesta no se puede abrir.');
  if (action === 'open' && poll.deadline && Date.parse(poll.deadline) <= now) fail('Actualiza o elimina la fecha límite antes de abrir la encuesta.');
  if (!['open', 'close', 'publish'].includes(action)) fail('Acción desconocida.');
  return { ...poll, status: { open: 'open', close: 'closed', publish: 'published' }[action] };
}

/** Escribe primero en disco: si se agota la cuota, no confirma cambios ficticios. */
export function persist(storage, state) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { fail('No se pudo guardar. El almacenamiento está bloqueado o lleno. Exporta una copia y reduce el número de imágenes.'); }
  return state;
}

export function restore(storage, catalog) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return { ...structuredClone(catalog), votes: {} };
  const parsed = JSON.parse(raw);
  const checked = validateCatalog(parsed);
  if (!Object.hasOwn(parsed, 'background')) checked.background = catalog.background;
  // Completa solo las ilustraciones que faltaban en la primera edición.
  if (checked.revision === 'edicion-inicial-1' && catalog.revision === 'edicion-ilustrada-2') {
    for (const poll of checked.polls.filter(p => p.demo)) {
      const sample = catalog.polls.find(p => p.id === poll.id);
      for (const option of poll.options) {
        const original = sample?.options.find(o => o.id === option.id && o.text === option.text);
        if (!option.image && original) option.image = original.image;
      }
    }
    checked.revision = catalog.revision;
  }
  const votes = {};
  for (const poll of checked.polls) {
    const choice = parsed.votes && Object.hasOwn(parsed.votes, poll.id) ? parsed.votes[poll.id] : null;
    if (poll.options.some(option => option.id === choice)) votes[poll.id] = choice;
  }
  return { ...checked, votes };
}

export const totalVotes = poll => poll.options.reduce((sum, option) => sum + option.votes, 0);
export function results(poll) {
  if (effectiveStatus(poll) !== 'published') return null;
  const total = totalVotes(poll);
  return poll.options.map(option => ({ ...option, percent: total ? option.votes * 100 / total : 0 })).sort((a, b) => b.votes - a.votes);
}
