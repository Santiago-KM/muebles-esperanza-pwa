import { test, expect } from '@playwright/test';

test('CRUD completo en todas las colecciones, recarga y modo sin conexión', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByText('Hecho con cuidado.', { exact: false })).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  const nav = async label => page.getByRole('button', { name: label, exact: true }).click();
  const create = async name => { await nav('Nuevo registro'); await page.getByRole('textbox', { name: /^(Nombre|Nombre \/ folio)$/ }).fill(name); };
  const save = async () => { await nav('Guardar registro'); await expect(page.getByText('Registro guardado en este dispositivo.')).toBeVisible(); };
  const find = async name => page.getByRole('textbox', { name: 'Buscar registros' }).fill(name);
  const editName = async (name, next) => { await find(name); await nav('Editar'); await page.getByRole('textbox', { name: /^(Nombre|Nombre \/ folio)$/ }).fill(next); await save(); };
  await nav('Unidades'); await create('Unidad prueba'); await page.getByRole('textbox', { name: 'Abreviatura' }).fill('up'); await save();
  await editName('Unidad prueba', 'Unidad editada');
  await nav('Insumos'); await create('Insumo prueba'); await page.getByRole('radio', { name: 'Unidad editada (up)', exact: true }).click();
  await page.getByRole('textbox', { name: 'Costo de compra' }).fill('100'); await save(); await editName('Insumo prueba', 'Insumo editado');
  await nav('Muebles'); await create('Mueble prueba'); await nav('Agregar línea'); await page.getByRole('radio', { name: 'Insumo editado', exact: true }).click(); await save(); await editName('Mueble prueba', 'Mueble editado');
  await nav('Combos'); await create('Combo prueba'); await nav('Agregar línea'); await page.getByRole('radio', { name: 'Mueble editado', exact: true }).click(); await save(); await editName('Combo prueba', 'Combo editado');
  await nav('Cotizaciones'); await create('COT prueba'); await page.getByRole('textbox', { name: 'Cliente', exact: true }).fill('Cliente prueba'); await nav('Agregar línea'); await page.getByRole('radio', { name: 'Combo editado', exact: true }).click(); await save(); await editName('COT prueba', 'COT editada');
  await nav('Pedidos'); await create('PED prueba'); await page.getByRole('radio', { name: /COT editada/ }).click(); await save(); await editName('PED prueba', 'PED editado');
  await page.reload(); await nav('Pedidos'); await find('PED editado'); await expect(page.getByText('PED editado', { exact: true })).toBeVisible();
  await context.setOffline(true); await page.reload(); await nav('Pedidos'); await find('PED editado'); await nav('Ver detalle'); await expect(page.getByText('Combo editado · 1', { exact: false })).toBeVisible();
  for (const [tab, name] of [['Pedidos', 'PED editado'], ['Cotizaciones', 'COT editada'], ['Combos', 'Combo editado'], ['Muebles', 'Mueble editado'], ['Insumos', 'Insumo editado'], ['Unidades', 'Unidad editada']]) {
    await nav(tab); await find(name); await nav('Eliminar'); await nav('Confirmar eliminación'); await expect(page.getByText('Registro eliminado.')).toBeVisible(); await expect(page.getByText('0 registros', { exact: true })).toBeVisible();
  }
  await page.reload(); await nav('Unidades'); await find('Unidad editada'); await expect(page.getByText('0 registros', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('respaldo y restauración, validación e interfaz móvil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Datos y respaldo', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar respaldo JSON' }).click();
  const download = await downloadPromise;
  await page.getByLabel('Archivo de respaldo').setInputFiles(await download.path());
  await page.getByRole('button', { name: 'Confirmar restauración' }).click();
  await expect(page.getByText('Respaldo restaurado.')).toBeVisible();
  await page.getByLabel('Archivo de respaldo').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('alert')).toContainText('incompatible');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest.display).toBe('standalone'); expect(manifest.icons).toHaveLength(2);
});
