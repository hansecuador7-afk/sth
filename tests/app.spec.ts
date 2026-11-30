import { expect, test } from '@playwright/test';

test.describe('StH', () => {
  test('muestra la portada y navega al importador', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Tus videos/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Crear mi sticker' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();

    await page.getByRole('link', { name: 'Crear mi sticker' }).click();
    await expect(page).toHaveURL(/#\/import/);
    await expect(page.getByRole('heading', { name: 'Tu video, listo para sonar.' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('crea un proyecto con el clip de prueba y edita el audio', async ({ page, browserName }) => {
    test.skip(
      browserName === 'webkit',
      'WebKit headless no incluye códecs de video. El flujo se valida en Chromium y en iPhone real.',
    );
    await page.goto('/#/import');
    await page.getByRole('button', { name: 'Usar el clip de prueba' }).click();
    await expect(page).toHaveURL(/#\/editor\//, { timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Abrir vista previa' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Clip' })).toHaveAttribute('aria-selected', 'true');

    await page.getByRole('tab', { name: 'Audio' }).click();
    await expect(page.getByRole('button', { name: 'Original' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sin sonido' })).toBeVisible();
    await page.getByRole('button', { name: 'Sin sonido' }).click();
    await expect(page.getByText('Tu sticker se exportará sin pista de audio.')).toBeVisible();

    await page.getByRole('button', { name: 'Abrir vista previa' }).click();
    await expect(page).toHaveURL(/#\/preview\//);
    await expect(page.getByText('Sticker sin sonido')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Exportar y compartir' })).toBeVisible();

    await page.getByRole('link', { name: 'Exportar y compartir' }).click();
    await expect(page).toHaveURL(/#\/export\//);
    await expect(page.getByRole('heading', { name: 'Tu sticker está listo.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Agregar a WhatsApp' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generar MP3' })).toBeDisabled();
  });

  test('la guía de WhatsApp es honesta y enlaza a la ayuda oficial', async ({ page, browserName }) => {
    test.skip(
      browserName === 'webkit',
      'WebKit headless no incluye códecs de video. El flujo se valida en Chromium y en iPhone real.',
    );
    await page.goto('/#/import');
    await page.getByRole('button', { name: 'Usar el clip de prueba' }).click();
    await expect(page).toHaveURL(/#\/editor\//, { timeout: 60_000 });
    await page.getByRole('button', { name: 'Abrir vista previa' }).click();
    await page.getByRole('link', { name: 'Exportar y compartir' }).click();
    await page.getByRole('button', { name: 'Agregar a WhatsApp' }).click();

    await expect(page.getByText('No podemos añadir el sticker por ti.')).toBeVisible();
    await expect(page.getByRole('link', { name: /Ayuda oficial de WhatsApp/ })).toHaveAttribute(
      'href',
      /faq\.whatsapp\.com/,
    );
  });

  test('el tema cambia y se recuerda al recargar', async ({ page }) => {
    await page.goto('/');
    const initial = await page.evaluate(() => document.documentElement.dataset.theme);
    const next = initial === 'dark' ? 'light' : 'dark';
    const buttonName = initial === 'dark' ? 'Cambiar al tema claro' : 'Cambiar al tema oscuro';

    await page.getByRole('button', { name: buttonName }).click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe(next);

    await page.reload();
    await expect(page.getByRole('heading', { name: /Tus videos/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(next);
  });

  test('no hay desbordamiento horizontal en iPhone', async ({ page }) => {
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
