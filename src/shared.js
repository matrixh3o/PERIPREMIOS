import { SUPABASE_URL, SUPABASE_KEY } from './connection.js';
import { validateCatalog } from './model.js';

export const shared = Boolean(SUPABASE_URL || SUPABASE_KEY);
const sessionKey = 'peripremios:management';
const browserKey = 'peripremios:browser';
let token = '';
let browser = null;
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
  for (const [index,poll] of checked.polls.entries()) {
    if (data.polls[index].hasVotes) poll.hasVotes = true;
  }
  return { ...checked, votes: data.votes || {} };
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
