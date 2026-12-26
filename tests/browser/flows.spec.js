import { test, expect } from '@playwright/test';

// Estas pruebas usan solo el catálogo de muestra y nunca escriben en Supabase.
test.beforeEach(async ({ page }) => {
  await page.route('**/src/connection.js', route => route.fulfill({
    contentType: 'text/javascript', body: "export const SUPABASE_URL='', SUPABASE_KEY='';"
  }));
  await page.route('**/src/config.js', route => route.fulfill({
    contentType: 'text/javascript', body: "export const ADMIN_PASSWORD='peripremios-admin';"
  }));
});

async function cropFixture(page) {
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 800; canvas.height = 400;
    const context = canvas.getContext('2d');
    context.fillStyle = '#c653a0'; context.fillRect(0, 0, 800, 400);
    context.fillStyle = '#f4e6cc'; context.fillRect(200, 0, 400, 400);
    context.fillStyle = '#dca037'; context.fillRect(300, 100, 200, 200);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name: 'imagen-de-prueba.png', mimeType: 'image/png', buffer: Buffer.from(encoded, 'base64') };
}

async function clearToast(page) {
  await expect(page.locator('#toast')).not.toHaveClass(/visible/, { timeout: 7000 });
}

async function login(page) {
  await page.goto('#/admin');
  await page.getByLabel('Contraseña de administrador').fill('peripremios-admin');
  await page.getByRole('button', { name: 'Entrar al panel' }).click();
  await expect(page.getByRole('heading', { name: 'Panel de encuestas' })).toBeVisible();
}

test('subruta Pages: voto único persistente, búsqueda y borradores ocultos', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Encuestas' })).toBeAttached();
  await expect(page.locator('header')).not.toContainText(/admin/i);
  await expect(page.locator('[data-poll-card="momento-del-ano"]')).toHaveCount(0);
  await page.getByRole('button', {name: 'Contenido',exact:true}).click();
  await expect(page.locator('[data-poll-card]')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Premio sorpresa' })).toHaveCount(0);
  const card = page.locator('[data-poll-card="momento-del-ano"]');
  await card.getByRole('radio', {name:'El clip legendario'}).check();
  await card.getByRole('button', { name: 'Confirmar mi voto' }).click();
  await expect(card.getByRole('button', { name: 'Tu voto está guardado' })).toBeDisabled();
  await card.getByRole('button',{name:/Ampliar/}).first().click();
  await expect(page.getByRole('dialog').locator('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', {name: 'Contenido',exact:true}).click();
  await expect(card.getByRole('button', { name: 'Tu voto está guardado' })).toBeDisabled();
  await page.getByRole('button', {name:'Comunidad',exact:true}).click();
  await page.getByRole('searchbox', { name: 'Buscar categorías' }).fill('MVP');
  await expect(page.locator('[data-poll-card]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'MVP del chat' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('admin: contraseña, borrador, apertura, voto, cierre y publicación', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('.main-nav')).toBeVisible();
  await page.keyboard.press('Control+i');
  await page.getByLabel('Contraseña de administrador').fill('incorrecta');
  await page.getByRole('button', { name: 'Entrar al panel' }).click();
  await expect(page.getByRole('alert')).toContainText('no es correcta');
  await login(page);
  await page.getByRole('button', { name: 'Nueva encuesta' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Categoría de prueba');
  await page.getByLabel('Descripción', { exact: true }).fill('Un premio nuevo para comprobar todo el flujo.');
  await page.getByLabel('Opción 1', { exact: true }).fill('Primera estrella');
  await page.getByLabel('Opción 2', { exact: true }).fill('Segunda estrella');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  let row = page.locator('.admin-row').filter({ hasText: 'Categoría de prueba' });
  await expect(row).toContainText('Borrador');
  await expect(row.getByRole('button', { name: 'Publicar resultados' })).toHaveCount(0);
  await row.getByRole('button', { name: 'Abrir', exact: true }).click();
  await page.getByRole('button', { name: 'Encuestas', exact: true }).click();
  const card = page.locator('[data-poll-card]').filter({ hasText: 'Categoría de prueba' });
  await card.getByLabel('Primera estrella').check();
  await card.getByRole('button', { name: 'Confirmar mi voto' }).click();
  await page.keyboard.press('Control+i');
  row = page.locator('.admin-row').filter({ hasText: 'Categoría de prueba' });
  await row.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: 'Resultados', exact: true }).click();
  await expect(page.locator('main')).not.toContainText('Categoría de prueba');
  await expect(page.locator('.result-card').filter({ hasText: 'Categoría de prueba' })).toHaveCount(0);
  await page.keyboard.press('Control+i');
  await row.getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('button', { name: 'Resultados', exact: true }).click();
  const result = page.locator('.result-card').filter({ hasText: 'Categoría de prueba' });
  await expect(result).toContainText('100%');
  await expect(result).toContainText('Primera estrella');
  await page.keyboard.press('Control+i');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByLabel('Contraseña de administrador')).toBeVisible();
});

test('recortador: cancelar, arrastrar, zoom, tamaño, previsualización y guardado 1:1', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Nueva encuesta' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Premio con imagen');
  await page.getByLabel('Opción 2', { exact: true }).fill('Una alternativa');
  const file = await cropFixture(page);
  await page.getByLabel('Subir imagen de opción 1', { exact: true }).setInputFiles(file);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.locator('.option-image-control img')).toHaveCount(0);
  await page.getByLabel('Subir imagen de opción 1', { exact: true }).setInputFiles(file);
  await page.getByRole('slider', { name: 'Zoom' }).fill('2');
  await page.getByRole('slider', { name: 'Tamaño del encuadre' }).fill('240');
  const canvas = page.locator('.crop-frame canvas');
  const bounds = await canvas.boundingBox();
  await page.mouse.move(bounds.x + 100, bounds.y + 100);
  await page.mouse.down(); await page.mouse.move(bounds.x + 120, bounds.y + 130); await page.mouse.up();
  await canvas.focus(); await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Aplicar recorte' }).click();
  await expect(page.locator('.option-image-control img')).toHaveCount(1);
  const dimensions = await page.locator('.option-image-control img').evaluate(async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; });
  expect(dimensions).toEqual([512, 512]);
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  const row = page.locator('.admin-row').filter({ hasText: 'Premio con imagen' });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Abrir', exact: true }).click();
  await page.getByRole('button', { name: 'Encuestas', exact: true }).click();
  const card = page.locator('[data-poll-card]').filter({ hasText: 'Premio con imagen' });
  await expect(card.locator('img')).toHaveCount(1);
  await card.getByRole('radio', { name: 'Opción 1' }).check();
  await card.getByRole('button', { name: 'Confirmar mi voto' }).click();
  await page.keyboard.press('Control+i');
  await row.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await row.getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('button', { name: 'Resultados', exact: true }).click();
  await expect(page.locator('.result-card').filter({ hasText: 'Premio con imagen' }).locator('img')).toHaveCount(1);
});

test('persistencia llena: no confirma un voto que no pudo guardar', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('[data-poll-card]')).toHaveCount(3);
  await page.getByRole('button',{name:'Contenido',exact:true}).click();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); }; });
  const card = page.locator('[data-poll-card="momento-del-ano"]');
  await card.getByRole('radio', {name:'El clip legendario'}).check();
  await card.getByRole('button', { name: 'Confirmar mi voto' }).click();
  await expect(page.getByRole('status')).toContainText('No se pudo guardar');
  await expect(card.getByRole('button', { name: 'Confirmar mi voto' })).toBeEnabled();
});

test('importación validada y textos escapados; cancelar eliminación conserva datos', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Importar JSON' }).click();
  await page.locator('#import-file').setInputFiles({ name: 'invalido.json', mimeType: 'application/json', buffer: Buffer.from('{"polls":[]}') });
  await expect(page.getByRole('status')).toContainText('version: 1');
  const row = page.locator('.admin-row').first();
  await row.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('.admin-row')).toHaveCount(7);
  await page.getByRole('button', { name: 'Nueva encuesta' }).click();
  await page.getByLabel('Título', { exact: true }).fill('<img src=x onerror=alert(1)>');
  await page.getByLabel('Opción 1', { exact: true }).fill('<script>alert(1)</script>');
  await page.getByLabel('Opción 2', { exact: true }).fill('Texto normal');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page.getByRole('heading', { name: '<img src=x onerror=alert(1)>' })).toBeVisible();
  await expect(page.locator('.admin-row-info img')).toHaveCount(0);
});

test('capturas de las tres vistas y móvil sin desbordamiento', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('[data-poll-card]')).toHaveCount(3);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...Array.from(document.images, img=>{ img.loading='eager'; return img.decode(); })]));
  await page.screenshot({ path: 'docs/encuestas-desktop.png', fullPage: true });
  await page.goto('#/resultados');
  await expect(page.locator('.result-card')).toHaveCount(1);
  await page.screenshot({ path: 'docs/resultados-desktop.png', fullPage: true });
  await login(page);
  await clearToast(page);
  await page.getByRole('button', { name: 'Nueva encuesta' }).click();
  await page.getByLabel('Subir imagen de opción 1', { exact: true }).setInputFiles(await cropFixture(page));
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: 'docs/recortador.png' });
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Volver al panel', exact: false }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Volver al panel', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const hash of ['#/encuestas', '#/resultados', '#/admin']) {
    await page.goto(hash);
    await expect(page.locator('.site-header')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.goto('#/encuestas');
  await expect(page.locator('[data-poll-card]')).toHaveCount(3);
  await page.evaluate(() => Promise.all(Array.from(document.images, img=>{ img.loading='eager'; return img.decode(); })));
  const third = await page.locator('[data-poll-card="mvp-del-chat"] .choice').last().boundingBox();
  expect(Math.abs(third.x + third.width / 2 - 195)).toBeLessThan(2);
  await page.screenshot({ path: 'docs/encuestas-mobile.png', fullPage: true });
});

test('ampliar una imagen conserva la selección y el filtro de resultados respeta la sección', async ({page}) => {
  await page.goto('');
  const card = page.locator('[data-poll-card="mvp-del-chat"]');
  await card.getByRole('radio').first().check();
  await card.getByRole('button',{name:/Ampliar/}).last().click();
  await expect(page.getByRole('dialog').locator('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card.getByRole('radio').first()).toBeChecked();
  await page.getByRole('button',{name:'Resultados',exact:true}).click();
  await expect(page.locator('.result-row img')).toHaveCount(3);
  await expect(page.locator('main')).not.toContainText(/MVP del chat|Abierta|Cerrada/);
  await page.locator('.result-row .zoom').first().click();
  await page.getByRole('dialog').getByRole('button').click();
  await page.getByRole('button',{name:'Contenido',exact:true}).click();
  await expect(page.locator('main')).toContainText('Aún no hay resultados publicados');
  await expect(page.locator('main')).not.toContainText(/Momento del año|El meme inmortal|Abierta|Cerrada/);
  await expect(page.locator('.result-card')).toHaveCount(0);
});

test('fondo panorámico, vista previa, persistencia, exportación y restauración', async ({ page }) => {
  await login(page);
  const file = await cropFixture(page);
  const background = () => page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage);
  const original = await background();
  expect(original).toContain('radial-gradient');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', {name:'Subir imagen'}).click();
  await (await picker).setFiles(file);
  await page.getByRole('dialog').getByRole('button',{name:'Cancelar'}).click();
  expect(await background()).toBe(original);
  await page.locator('#background-file').setInputFiles(file);
  await page.getByRole('button',{name:'Aplicar fondo'}).click();
  await expect(page.getByRole('button',{name:'Restaurar puntos'})).toBeVisible();
  const custom = await background();
  expect(custom).toContain('data:image/webp');
  await page.reload();
  await page.getByRole('button',{name:'Encuestas',exact:true}).click();
  await expect(page.locator('.poll-card').first()).toBeVisible();
  expect(await background()).toBe(custom);
  await expect(page.locator('body')).not.toContainText(/Un voto por navegador|Encuesta de ejemplo · Voto local|Los votos se guardan solo/);
  await page.getByRole('button',{name:'Resultados',exact:true}).click();
  await expect(page.locator('.result-card')).toBeVisible();
  expect(await background()).toBe(custom);
  await page.keyboard.press('Control+i');
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:/Exportar JSON/}).click();
  const path = await (await download).path();
  await page.getByRole('button',{name:'Restaurar puntos'}).click();
  expect(await background()).toBe(original);
  await page.locator('#import-file').setInputFiles(path);
  await page.getByRole('dialog').getByRole('button',{name:'Importar catálogo'}).click();
  await expect(page.getByRole('button',{name:'Restaurar puntos'})).toBeVisible();
  expect(await background()).toBe(custom);
  const ratio = await page.evaluate(async () => {
    const img = new Image();
    img.src = JSON.parse(localStorage.getItem('peripremios:v1')).background;
    await img.decode();
    return img.width / img.height;
  });
  expect(ratio).toBe(2);
});
