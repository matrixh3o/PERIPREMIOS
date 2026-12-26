import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

// PostgreSQL en memoria. Solo se simulan los roles y la identidad de Supabase Auth.
export async function database() {
  const pg = new PGlite();
  const id='00000000-0000-4000-8000-000000000001'
  await pg.exec(`create schema auth;create role authenticated;create role anon;
  create table auth.users (id uuid primary key,email text,email_confirmed_at timestamptz);
  insert into auth.users values ('${id}','pericristodbz@gmail.com',now());
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;`)
  await pg.exec(fs.readFileSync('supabase/peripremios.sql','utf8'))
  await pg.exec(fs.readFileSync('supabase/administradores.sql','utf8'))
  await pg.exec(fs.readFileSync('supabase/recuentos.sql','utf8'))
  const rpc=(name,p,admin=false)=>pg.transaction(async db=>{
   await db.exec('set local role '+(admin?'authenticated':'anon'))
   if(admin)await db.query("select set_config('test.uid',$1,true)", [admin===true?id:admin])
   const q={peri_counts:[],peri_admins:['action','address','member'],peri_save:['changes','expected_revision'],peri_read:['browser_id','known_revision','manage'],peri_vote:['browser_id','poll_id','option_id','expected_revision']}[name]
   const args=q.map(k=>typeof p[k]==='object'&&p[k]!==null?JSON.stringify(p[k]):p[k]??null)
   return (await db.query('select public.'+name+'('+q.map((k,i)=>'$'+(i+1)).join(',')+') as result',args)).rows[0].result
  })
  const seed=JSON.parse(fs.readFileSync('data/encuestas.json','utf8'))
  seed.polls=seed.polls.filter(p=>p.status!=='published')
  await rpc('peri_save',{changes:seed,expected_revision:'1'},true)
  return { pg, rpc, seed };
}
