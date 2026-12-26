// PERIPREMIOS: alta de cuentas. Las claves de servidor nunca se envían al cliente.
import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Cache-Control': 'no-store',
};
const reply = (status: number, message: string) => Response.json({ message }, { status, headers });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply(405, 'invalid_method');
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return reply(401, 'owner_only');
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default
      || Deno.env.get('SUPABASE_ANON_KEY')!;
    const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    const caller = createClient(url, anon, { auth, global: { headers: { Authorization: authorization } } });
    // El rol se obtiene de Postgres con la sesión de quien llama, nunca del formulario.
    const { data: team, error } = await caller.rpc('peri_admins', { action: 'list' });
    if (error || !team?.owner) return reply(403, 'owner_only');

    const { email, password } = await req.json();
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== 'string' || password.length < 12 || password.length > 72)
      return reply(400, 'invalid_credentials');
    if (team.owner.toLowerCase() === email.toLowerCase()) return reply(400, 'owner_protected');

    const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
      || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const service = createClient(url, key, { auth });
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) {
      const exists = ['email_exists','user_already_exists'].includes(created.error?.code || '');
      return reply(400, exists ? 'account_exists' : 'invalid_credentials');
    }
    // Si el alta de permisos falla, el propietario puede reintentar con «Cuenta existente».
    const { data, error: grantError } = await caller.rpc('peri_admins',
      { action: 'add', address: email, member: created.data.user.id });
    if (grantError) return reply(409, 'grant_incomplete');
    return Response.json(data, { headers });
  } catch {
    return reply(500, 'creation_failed');
  }
});
// Fin de PERIPREMIOS
