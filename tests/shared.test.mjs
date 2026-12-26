// Ejecuta el esquema real con roles de prueba, sin conexión a Supabase.
import { test } from 'node:test';
import { database } from './database.mjs';
import assert from 'node:assert/strict';

test('Supabase protege borradores, valida cada voto y reserva los recuentos privados al panel', async t => {
 const { pg, rpc, seed } = await database();
 t.after(() => pg.close());
 const v={browser_id:crypto.randomUUID(),poll_id:'mvp-del-chat',option_id:'memes',expected_revision:'2'}
 const read=()=>rpc('peri_read',{...v,manage:false})
 await assert.rejects(rpc('peri_read',{...v,manage:true}))
 await assert.rejects(rpc('peri_save',{changes:seed,expected_revision:'2'}))
 await assert.rejects(rpc('peri_counts',{}), /permission denied/)
 assert.deepEqual(await rpc('peri_counts',{},true),{})
 await rpc('peri_vote',v)
 assert.deepEqual(await rpc('peri_counts',{},true),{'mvp-del-chat':{memes:1}})
 await assert.rejects(rpc('peri_vote',v),/duplicate_vote/)
 await rpc('peri_vote',{...v,browser_id:crypto.randomUUID()})
 assert.deepEqual(await rpc('peri_counts',{},true),{'mvp-del-chat':{memes:2}})
 const poll=data=>data.polls.find(p=>p.id===v.poll_id)
 assert.equal(poll(await read()).options[1].votes,0)
 assert.equal((await read()).polls.length,5)
 poll(seed).status='published'
 await assert.rejects(rpc('peri_save',{changes:seed,expected_revision:'2'},true),/close_first/)
 poll(seed).status='closed'
 await rpc('peri_save',{changes:seed,expected_revision:'2'},true)
 await assert.rejects(rpc('peri_vote',{...v,expected_revision:'3'}),/poll_closed/)
 assert.equal(poll(await read()).options[1].votes,0)
 assert.equal((await rpc('peri_counts',{},true))[v.poll_id].memes,2)
 poll(seed).status='published'
 await rpc('peri_save',{changes:seed,expected_revision:'3'},true)
 assert.equal(poll(await read()).options[1].votes,2)
 assert.equal(await rpc('peri_read',{...v,known_revision:'4'}),null)
 await assert.rejects(rpc('peri_save',{changes:seed,expected_revision:'3'},true),/catalog_changed/)
 await pg.exec('update auth.users set email_confirmed_at=null')
 await assert.rejects(rpc('peri_read',{...v,manage:true},true),/denegado/)
 await pg.exec("update auth.users set email='votante@example.com', email_confirmed_at=now()")
 await assert.rejects(rpc('peri_save',{changes:seed,expected_revision:'4'},true),/denegado/)
})

test('solo la persona propietaria concede acceso y la retirada invalida sesiones abiertas', async t => {
  const {pg, rpc, seed} = await database();
  t.after(() => pg.close());
  const member = '00000000-0000-4000-8000-000000000002';
  const address = 'editor@example.org';
  await pg.query('insert into auth.users values ($1,$2,null)', [member,address]);
  const change = (action,session=true) => rpc('peri_admins',{action,address,member},session);
  await assert.rejects(change('list',false));
  await assert.rejects(change('add',member), /owner_only/);
  await assert.rejects(change('add'), /no_verified_account/);
  await pg.query('update auth.users set email_confirmed_at=now() where id=$1',[member]);
  await assert.rejects(change('list',member), /owner_only/);
  assert.equal((await change('add')).members.length,1);
  assert.equal((await change('add')).members.length,1);
  assert.equal(await change('list',member),null);
  assert.deepEqual(await rpc('peri_counts',{},member),{})
  await assert.rejects(change('remove',member), /owner_only/);
  await assert.rejects(rpc('peri_admins',{action:'add',address:'pericristodbz@gmail.com'},true),/owner_protected/);
  await rpc('peri_save',{changes:seed,expected_revision:'2'},member);
  assert.equal((await change('remove')).members.length,0);
  await assert.rejects(rpc('peri_save',{changes:seed,expected_revision:'3'},member),/denegado/);
  await assert.rejects(rpc('peri_counts',{},member),/denegado/)
  await assert.rejects(rpc('peri_read',{manage:true},member),/denegado/);
  assert.equal((await pg.query('select count(*)::int as n from auth.users')).rows[0].n,2);
});
