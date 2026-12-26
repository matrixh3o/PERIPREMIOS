import { SUPABASE_URL, SUPABASE_KEY } from './connection.js';
import { validateCatalog } from './model.js';

export const shared = Boolean(SUPABASE_URL || SUPABASE_KEY);
const sessionKey = 'peripremios:management';
const browserKey = 'peripremios:browser';
let token = '';
let browser = null;
// La lista solo se solicita en sesiones administrativas. Los delegados reciben null.
export let team = null;
export async function manageUsers(action, fields = {}) {
  if (!token) throw new Error('Inicia sesión para continuar.');
  const data = action === 'create'
    ? await request('/functions/v1/peri-create-admin', fields, token)
    : await request('/rest/v1/rpc/peri_admins', { action, ...fields }, token);
  if (action !== 'list' && !data?.owner) throw new Error('No se pudo confirmar el cambio de acceso.');
  team = data;
}
export const hasSession = () => Boolean(token);

export function initialize(storage) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) || !SUPABASE_KEY.startsWith('sb_publishable_')) {
    throw new Error('Falta configurar la conexión pública con Supabase.');
  }
  try { token = sessionStorage.getItem(sessionKey) || ''; } catch { /* Solo en memoria */ }
  try {
    const saved = storage.getItem(browserKey);
    const id = saved && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(saved) ? saved : crypto.randomUUID();
    if (saved !== id) storage.setItem(browserKey, id);
    browser = id;
  } catch { /* Se puede consultar sin almacenar un identificador, pero no votar. */ }
}

const messages = {
  owner_only: 'Solo la cuenta propietaria puede gestionar administradores.',
  owner_protected: 'La cuenta propietaria ya tiene acceso permanente.',
  no_verified_account: 'No hay una cuenta confirmada con ese correo. Comprueba la dirección o crea una cuenta nueva.',
  account_exists: 'Ese correo ya tiene cuenta. Elige «Cuenta existente» para darle acceso sin cambiar su contraseña.',
  invalid_credentials: 'Revisa el correo y usa una contraseña nueva de entre 12 y 72 caracteres.',
  grant_incomplete: 'Cuenta creada. Selecciona «Cuenta existente» para terminar de darle acceso.',
  creation_failed: 'No se pudo confirmar el alta. Comprueba si la cuenta ya existe.',
  duplicate_vote: 'Ya votaste en esta encuesta.',
  invalid_option: 'Esta opción ya no existe.',
  poll_closed: 'Esta encuesta ya está cerrada.',
  catalog_changed: 'Las encuestas cambiaron. Actualiza la página antes de volver a guardar.',
  options_locked: 'Ya hay votos. Conserva los nominados originales.',
  close_first: 'Cierra la encuesta antes de publicar sus resultados.',
  already_published: 'Los resultados ya se publicaron.',
  invalid_catalog: 'No se pudo guardar el catálogo. Revisa los datos y el tamaño de las imágenes.',
};

async function request(path, body, access = '', method = 'POST') {
  const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  if (access) headers.Authorization = 'Bearer ' + access;
  let response;
  try {
    response = await fetch(SUPABASE_URL + path, {
      method, headers, body: JSON.stringify(body), cache: 'no-store',
      signal: AbortSignal.timeout(18000), redirect: 'error', credentials: 'omit',
    });
  } catch {
    throw new Error('No se pudo confirmar la operación. Comprueba la conexión y recarga la página.');
  }
  const data = await response.json().catch(() => null);
  if (response.ok) return data;
  const error = new Error(messages[data?.message] || (path.startsWith('/auth/') ?
    'Revisa el correo, la contraseña y la confirmación de la cuenta.' :
    [401,403].includes(response.status) ? 'Acceso denegado o sesión caducada. Inicia sesión de nuevo.' :
    'No se pudo completar la operación en el servidor.'));
  error.code = data?.message;
  error.auth = [401,403].includes(response.status);
  throw error;
}

export function clearSession() {
  const previous = token;
  token = '';
  team = null;
  try { sessionStorage.removeItem(sessionKey); } catch { /* Solo en memoria */ }
  if (previous) request('/auth/v1/logout?scope=local', {}, previous).catch(() => {});
}

export async function signIn(email, password) {
  const session = await request('/auth/v1/token?grant_type=password', { email, password });
  if (!session?.access_token) throw new Error('No se pudo iniciar sesión.');
  token = session.access_token;
  try {
    const data = await readCatalog();
    try { sessionStorage.setItem(sessionKey, token); } catch { /* Solo en memoria */ }
    return data;
  } catch (error) { clearSession(); throw error; }
}

export async function changePassword(password) {
  if (!token) throw new Error('Inicia sesión en el panel.');
  await request('/auth/v1/user', { password }, token, 'PUT');
}

export async function readCatalog(known = null) {
  const data = await request('/rest/v1/rpc/peri_read',
    { browser_id: browser, known_revision: known, manage: hasSession() }, token);
  if (known !== null && data === null) return null;
  const checked = validateCatalog(data);
  if (hasSession()) await manageUsers('list');
  for (const [index,poll] of checked.polls.entries()) {
    if (data.polls[index].hasVotes) poll.hasVotes = true;
  }
  return { ...checked, votes: data.votes || {} };
}

// Este recuento privado jamás se incorpora al catálogo público.
export async function readCounts() {
  if (!token) throw new Error('Inicia sesión en el panel.');
  const counts = await request('/rest/v1/rpc/peri_counts', {}, token);
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) {
    throw new Error('No se pudo leer el recuento.');
  }
  return counts;
}

export async function saveCatalog(next, revision) {
  if (!token) throw new Error('Inicia sesión en el panel.');
  const changes = validateCatalog(next);
  const saved = await request('/rest/v1/rpc/peri_save', { changes, expected_revision: revision }, token);
  if (!saved) throw new Error('No se pudo confirmar el cambio.');
  return readCatalog();
}

export async function castVote(pollId, optionId, revision) {
  if (!browser) throw new Error('Activa el almacenamiento del navegador para votar.');
  await request('/rest/v1/rpc/peri_vote', {
    browser_id: browser, poll_id: pollId, option_id: optionId, expected_revision: revision,
  });
}
