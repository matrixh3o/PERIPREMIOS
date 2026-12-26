// Ejecuta el esquema real con roles de prueba, sin conexión a Supabase.
import { test } from 'node:test';
import { database } from './database.mjs';
import assert from 'node:assert/strict';

test('Supabase protege borradores, valida cada voto y suma solo al publicar', async t => {
 const { pg, rpc, seed } = await database();
 t.after(() => pg.close());
 const v={browser_id:crypto.randomUUID(),poll_id:'mvp-del-chat',option_id:'memes',expected_revision:'2'}
 const read=()=>rpc('peri_read',{...v,manage:false})
 await assert.rejects(rpc('peri_read',{...v,manage:true}))
 await assert.rejects(rpc('peri_save',{changes:seed,expected_revision:'2'}))
 await rpc('peri_vote',v)
 await assert.rejects(rpc('peri_vote',v),/duplicate_vote/)
 await rpc('peri_vote',{...v,browser_id:crypto.randomUUID()})
 const poll=data=>data.polls.find(p=>p.id===v.poll_id)
 assert.equal(poll(await read()).options[1].votes,0)
 assert.equal((await read()).polls.length,5)
 poll(seed).status='published'
 await assert.rejects(rpc('peri_save',{changes:seed,expected_revision:'2'},true),/close_first/)
 poll(seed).status='closed'
 await rpc('peri_save',{changes:seed,expected_revision:'2'},true)
 await assert.rejects(rpc('peri_vote',{...v,expected_revision:'3'}),/poll_closed/)
 assert.equal(poll(await read()).options[1].votes,0)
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
