import { test, expect } from '@playwright/test';
import { database } from '../database.mjs';
import assert from 'node:assert/strict';

test('dos visitantes votan, ven el aviso y consultan el recuento publicado', async ({ browser }) => {
 test.setTimeout(90000);
 const { pg, rpc } = await database();
 const pages = [];
 try {
 const pageFor = async()=>{
   const page=await browser.newPage({viewport:{width:1440,height:1000}})
   pages.push(page)
   page.setDefaultTimeout(5000)
   page.on('pageerror', e=>console.log('ERROR',e.message))
   await page.route('**/src/connection.js',route=>route.fulfill({contentType:'text/javascript',body:"export const SUPABASE_URL='https://test.supabase.co',SUPABASE_KEY='sb_publishable_test';"}))
   await page.route('https://test.supabase.co/**',async route=>{
     const req=route.request()
     const path=new URL(req.url()).pathname
     const headers={'access-control-allow-origin':'*'}
     if(path.startsWith('/auth/'))return route.fulfill({headers,json:{access_token:'test'}})
     try{
       const data=await rpc(path.split('/').at(-1),req.postDataJSON(),req.headers().authorization==='Bearer test')
       return route.fulfill({headers,json:data??null})
     }catch(e){console.log(e.message);return route.fulfill({headers,status:400,json:{message:e.message}})}
   })
   await page.goto(test.info().project.use.baseURL)
   await page.waitForSelector('[data-poll-card]')
   return page
 }
 const a=await pageFor(),b=await pageFor(),c=await pageFor()
 await c.keyboard.press('Control+i')
 await c.locator('[name=email]').fill('admin@example.org')
 await c.locator('[name=password]').fill('test')
 await c.getByRole('button',{name:'Entrar al panel'}).click()
 await expect(c.getByRole('heading',{name:'Panel de encuestas'})).toBeVisible()
 await expect(c.locator('main')).not.toContainText(/Importar|Exportar|JSON|Encuestas compartidas|Recuperar encuestas/)
 const tally = c.locator('[data-tally="mvp-del-chat"]')
 await expect(tally.locator('[data-count]')).toHaveText(['0 votos','0 votos','0 votos'])
 for(const page of [a,b]){
    const card=page.locator('[data-poll-card="mvp-del-chat"]')
    await card.getByRole('radio').first().check()
    await card.getByRole('button',{name:/Confirmar/}).click()
    await card.getByText('Tu voto está guardado').waitFor()
    if(page===a){
      await c.getByRole('button',{name:'Actualizar votos'}).click()
      await expect(tally.locator('[data-total]')).toHaveText('1 voto')
    }
    await page.reload()
    await card.getByText('Tu voto está guardado').waitFor()
 }
 // El segundo voto debe aparecer por sí solo, sin cambiar la revisión del catálogo.
 await expect(tally.locator('[data-count]')).toHaveText(['2 votos','0 votos','0 votos'], {timeout:22000})
 await c.setViewportSize({width:360,height:800})
 expect(await c.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true)
 await c.setViewportSize({width:1440,height:1000})
 await c.screenshot({path:'docs/admin-desktop.png',fullPage:true})
 await expect(tally.locator('[data-total]')).toHaveText('2 votos')
 await expect(a.locator('[data-tally]')).toHaveCount(0)
 await c.getByRole('button',{name:'Actualizar votos'}).click()
 await expect(c.locator('[data-count-status]')).toContainText('Actualizado')
 await c.getByRole('button',{name:'Cambiar contraseña'}).click()
 const dialog = c.getByRole('dialog')
 await dialog.getByLabel('Nueva contraseña').fill('nueva-clave-de-prueba')
 await dialog.getByLabel('Repite la contraseña').fill('otra-clave-de-prueba')
 await dialog.getByRole('button',{name:'Guardar'}).click()
 await expect(dialog.getByRole('alert')).toHaveText(/coincidir/)
 await dialog.getByRole('button',{name:'Cancelar'}).click()
 const row=c.locator('.admin-row').filter({hasText:'MVP del chat'})
 await row.getByRole('button',{name:'Cerrar',exact:true}).click()
 await row.getByRole('button',{name:'Publicar resultados'}).waitFor()
 await expect(tally.locator('[data-count]')).toHaveText(['2 votos','0 votos','0 votos'])
 await a.getByRole('button',{name:'Resultados',exact:true}).click()
 await a.locator('.empty-state').waitFor()
 assert(!await a.locator('main').innerText().then(t=>t.includes('MVP')))
 await row.getByRole('button',{name:'Publicar resultados'}).click()
 await c.getByRole('dialog').getByRole('button',{name:'Publicar resultados'}).click()
 await row.getByText('Resultados publicados').waitFor()
 await a.locator('.result-card').waitFor({timeout:22000})
 assert((await a.locator('.result-card').innerText()).includes('2 votos'))
 await b.locator('.new-results').waitFor({timeout:18000})
 await b.getByRole('button',{name:'Resultados',exact:true}).click()
 assert((await b.locator('.result-card').innerText()).includes('2 votos'))

 assert.equal(await c.title(), 'PERIPREMIOS')
 await c.getByRole('button',{name:'Añadir administrador'}).click()
 await dialog.getByLabel('Tipo de cuenta').selectOption('add')
 await dialog.getByLabel('Correo electrónico').fill('editor@example.org')
 await pg.exec("insert into auth.users values ('00000000-0000-4000-8000-000000000002','editor@example.org',now())")
 await dialog.getByRole('button',{name:'Dar acceso'}).click()
 await expect(c.locator('.team-panel')).toContainText('editor@example.org')
 await c.getByRole('button',{name:'Retirar acceso'}).click()
 await dialog.getByRole('button',{name:'Retirar acceso'}).click()
 await expect(c.locator('.team-panel')).not.toContainText('editor@example.org')

 await c.getByRole('button',{name:'Cerrar sesión'}).click()
 await expect(c.locator('[name=email]')).toBeVisible()
 await expect(c.locator('[data-tally]')).toHaveCount(0)
 } finally {
   await Promise.all(pages.map(p => p.close()));
   await pg.close();
 }
});
