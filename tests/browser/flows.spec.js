import { test, expect } from '@playwright/test';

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
  await expect(page.getByRole('heading', { name: 'Tu mesa de duelo.' })).toBeVisible();
}

test('subruta Pages: voto único persistente, búsqueda y borradores ocultos', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Las leyendas las eliges tú.' })).toBeVisible();
  await expect(page.locator('[data-poll-card]')).toHaveCount(6);
  await expect(page.getByRole('heading', { name: 'Premio sorpresa' })).toHaveCount(0);
  const card = page.locator('[data-poll-card="momento-del-ano"]');
  await card.getByLabel('El clip legendario').check();
  await card.getByRole('button', { name: 'Confirmar mi voto' }).click();
  await expect(card.getByRole('button', { name: 'Tu voto está guardado' })).toBeDisabled();
  await page.reload();
  await expect(card.getByRole('button', { name: 'Tu voto está guardado' })).toBeDisabled();
  await page.getByRole('searchbox', { name: 'Buscar categorías' }).fill('MVP');
  await expect(page.locator('[data-poll-card]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'MVP del chat' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('admin: contraseña, borrador, apertura, voto, cierre y publicación', async ({ page }) => {
  await page.goto('#/admin');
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
  await page.getByRole('link', { name: 'Encuestas', exact: true }).click();
  const card = page.locator('[data-poll-card]').filter({ hasText: 'Categoría de prueba' });
  await card.getByLabel('Primera estrella').check();
  await card.getByRole('button', { name: 'Confirmar mi voto' }).click();
  await page.getByRole('link', { name: 'Administración' }).click();
  row = page.locator('.admin-row').filter({ hasText: 'Categoría de prueba' });
  await row.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('link', { name: 'Resultados', exact: true }).click();
  await expect(page.locator('.pending-list')).toContainText('Categoría de prueba');
  await expect(page.locator('.result-card').filter({ hasText: 'Categoría de prueba' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Administración' }).click();
  await row.getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('link', { name: 'Resultados', exact: true }).click();
  const result = page.locator('.result-card').filter({ hasText: 'Categoría de prueba' });
  await expect(result).toContainText('100%');
  await expect(result).toContainText('Primera estrella');
  await page.getByRole('link', { name: 'Administración' }).click();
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
  await page.getByRole('link', { name: 'Encuestas', exact: true }).click();
  const card = page.locator('[data-poll-card]').filter({ hasText: 'Premio con imagen' });
  await expect(card.locator('img')).toHaveCount(1);
  await card.getByRole('radio', { name: 'Opción 1' }).check();
  await card.getByRole('button', { name: 'Confirmar mi voto' }).click();
  await page.getByRole('link', { name: 'Administración' }).click();
  await row.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await row.getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Publicar resultados' }).click();
  await page.getByRole('link', { name: 'Resultados', exact: true }).click();
  await expect(page.locator('.result-card').filter({ hasText: 'Premio con imagen' }).locator('img')).toHaveCount(1);
});

test('persistencia llena: no confirma un voto que no pudo guardar', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('[data-poll-card]')).toHaveCount(6);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); }; });
  const card = page.locator('[data-poll-card="momento-del-ano"]');
  await card.getByLabel('El clip legendario').check();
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
  await expect(page.locator('[data-poll-card]')).toHaveCount(6);
  await page.screenshot({ path: 'docs/encuestas-desktop.png', fullPage: true });
  await page.goto('#/resultados');
  await expect(page.locator('.result-card')).toHaveCount(1);
  await page.screenshot({ path: 'docs/resultados-desktop.png', fullPage: true });
  await login(page);
  await clearToast(page);
  await page.screenshot({ path: 'docs/admin-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Nueva encuesta' }).click();
  await page.getByLabel('Subir imagen de opción 1', { exact: true }).setInputFiles(await cropFixture(page));
  await page.screenshot({ path: 'docs/recortador.png', fullPage: true });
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
  await page.screenshot({ path: 'docs/encuestas-mobile.png', fullPage: true });
});
