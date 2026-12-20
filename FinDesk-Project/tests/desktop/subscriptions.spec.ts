import {
  test,
  expect,
  _electron as electron,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { subscriptionImage } from '../fixtures/subscription-image.mjs';

async function launch(profile: string) {
  const env: Record<string, string> = { FINDESK_TEST_MODE: '1' };
  for (const [key, value] of Object.entries(process.env))
    if (value !== undefined && key !== 'ELECTRON_RUN_AS_NODE') env[key] = value;
  env['FINDESK_TEST_MODE'] = '1';
  const app = await electron.launch({ args: ['.', `--user-data-dir=${profile}`], env });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]!;
    window.setSize(1800, 1400);
    window.show();
    window.focus();
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('link', { name: 'Finanças', exact: true }).click();
  await page.getByRole('link', { name: 'Assinaturas', exact: true }).click();
  await expect(page.locator('fd-subscription-page')).toBeVisible();
  return { app, page };
}
async function clean(profile: string) {
  if (
    dirname(resolve(profile)) !== resolve(tmpdir()) ||
    !basename(profile).startsWith('findesk-subscriptions-ui-')
  )
    throw Error('Perfil inválido');
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
async function choose(page: Page, label: string, value: string) {
  const trigger = page.getByRole('button', { name: new RegExp(`^${label}:`) });
  await trigger.scrollIntoViewIfNeeded();
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
  await trigger.click();
  await page
    .getByRole('listbox', { name: label, exact: true })
    .locator(`[data-value="${value}"]`)
    .click();
}

async function openSubscriptionFilters(page: Page) {
  const panel = page.getByRole('dialog', { name: 'Filtrar assinaturas', exact: true });
  if (!(await panel.isVisible()))
    await page.getByRole('button', { name: 'Filtros de assinaturas', exact: true }).click();
  await expect(panel).toBeVisible();
  return panel;
}
async function selectSubscriptionFilter(page: Page, name: string, choice: string) {
  const panel = await openSubscriptionFilters(page),
    group = panel.getByRole('group', { name, exact: true });
  if (choice === 'Todas') {
    for (const checkbox of await group.getByRole('checkbox').all()) await checkbox.check();
  } else await group.getByRole('checkbox', { name: choice, exact: true }).check();
  if (choice !== 'Todas')
    for (const checkbox of await group.getByRole('checkbox').all()) {
      const label = await checkbox.evaluate((node) => node.closest('label')!.textContent!.trim());
      if (label !== choice) await checkbox.uncheck();
    }
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
}

async function addEditable(page: Page) {
  const parent = page.locator('fd-subscription-page');
  await expect(parent.locator('.subscription-content')).toHaveCount(3);
  await expect(parent.locator('.service-edit')).toHaveCount(0);
  await parent.getByRole('button', { name: 'Adicionar assinatura' }).click();
  const form = parent.locator('fd-subscription-form');
  await form.locator('[name="name"]').fill('Meu Plano');
  await form.locator('[name="amount"]').fill('29,90');
  await form.locator('[name="nextOn"]').fill('2026-11-01');
  await form.getByLabel('Escolher imagem da assinatura').setInputFiles({
    name: 'inicial.png',
    mimeType: 'image/png',
    buffer: subscriptionImage(120, 80),
  });
  await expect(form.locator('.preview-image img')).toBeVisible();
  await form.getByRole('button', { name: 'Salvar assinatura' }).click();
  const pencil = parent.getByRole('button', { name: 'Editar assinatura Meu Plano' });
  await expect(pencil).toBeVisible();
  return { parent, form, pencil };
}

test('F11d: lápis, teclado, prévia, atualização de imagem e retorno ao filtro sem alterar layout', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page;
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const { parent, form, pencil } = await addEditable(page);
    const layout = await page.evaluate(() => window.finDesk!.storage.getSubscriptionCardsLayout());
    await selectSubscriptionFilter(page, 'Periodicidade das assinaturas', 'Mensais');
    await parent.getByRole('button', { name: 'Selecionar Netflix' }).click();
    await parent.getByRole('button', { name: 'Selecionar Meu Plano' }).click();
    const selected = parent.locator('.selected-service strong');
    const logo = parent
      .locator('.selected-service')
      .filter({ hasText: 'Meu Plano' })
      .locator('img');
    await expect(logo).toBeVisible();
    const source = await logo.getAttribute('src');
    await parent
      .locator('.subscription-content')
      .filter({ has: page.getByRole('button', { name: 'Editar assinatura Meu Plano' }) })
      .screenshot({ path: 'test-results/f11d-card.png' });
    await pencil.press('Enter');
    const name = form.locator('[name="name"]');
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('Meu Plano');
    await expect(form.locator('[name="amount"]')).toHaveValue('29,90');
    await expect(form.locator('[name="nextOn"]')).toHaveValue('2026-11-01');
    await expect(form.locator('[name="accountId"] option')).toHaveCount(2);
    await expect(form.locator('.preview-image img')).toHaveAttribute('src', source!);
    await form.getByText('Remover imagem').click();
    await expect(form.locator('.preview-image')).toHaveText('MP');
    await name.fill('Descartar');
    await page.keyboard.press('Escape');
    await expect(pencil).toBeFocused();
    await expect(logo).toHaveAttribute('src', source!);
    await expect(selected).toHaveText(['Netflix', 'Meu Plano']);
    await parent.getByRole('button', { name: 'Expandir Meu Plano' }).click();
    await expect(parent.locator('.price-point.expected')).toHaveCount(1);
    await pencil.click();
    await form.getByLabel('Escolher imagem da assinatura').setInputFiles({
      name: 'troca.png',
      mimeType: 'image/png',
      buffer: subscriptionImage(80, 120),
    });
    await expect(form.locator('.preview-image img')).not.toHaveAttribute('src', source!);
    const replacement = await form.locator('.preview-image img').getAttribute('src');
    await expect(logo).toHaveAttribute('src', source!);
    await form.getByRole('button', { name: 'Cartão', exact: true }).click();
    await parent.locator('.subscription-body').screenshot({ path: 'test-results/f11d-ampla.png' });
    const save = form.getByRole('button', { name: 'Salvar alterações' });
    await save.click();
    await expect(logo).toHaveAttribute('src', replacement!);
    await expect(parent.locator('.service-visual img:visible').last()).toHaveAttribute(
      'src',
      replacement!,
    );
    await expect(selected).toHaveText(['Netflix', 'Meu Plano']);
    await pencil.click();
    await expect(form.locator('[name="cardId"]')).toHaveValue('card-demo');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 1000));
    await name.fill('Plano anual');
    await form.getByRole('button', { name: 'Anual', exact: true }).click();
    await form.locator('[name="amount"]').fill('240,00');
    await form.locator('[name="nextOn"]').fill('2027-01-02');
    await form.locator('[name="accountId"]').selectOption('demo-b');
    await form.getByText('Remover imagem').click();
    await expect(form.locator('.subscription-preview')).toContainText('R$ 20,00');
    await form.evaluate((node) => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: 'test-results/f11d-estreita.png' });
    await save.click();
    await expect(selected).toHaveText(['Netflix']);
    await expect(parent.getByRole('button', { name: 'Ver assinatura', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(selected).toHaveText(['Plano anual']);
    await expect(parent.locator('.service-initials')).toHaveText('PA');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 20,00');
    await expect(parent.locator('.charges-total')).toContainText('—');
    await expect(parent.locator('.next-renewal')).toContainText('R$ 240,00');
    await parent.getByRole('button', { name: 'Voltar à consulta anterior' }).click();
    await expect(selected).toHaveText(['Netflix']);
    await expect(parent.locator('.subscription-content')).toHaveCount(2);
    expect(await page.evaluate(() => window.finDesk!.storage.getSubscriptionCardsLayout())).toEqual(
      layout,
    );
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11d: formulário desatualizado mantém o rascunho e reabre com a versão atual', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page;
    const { parent, form, pencil } = await addEditable(page);
    await pencil.click();
    await form.locator('[name="name"]').fill('Rascunho');
    const concurrent = await page.evaluate(async () => {
      const storage = window.finDesk!.storage;
      const catalogue = await storage.getSubscriptionCatalogue();
      if (!catalogue.ok) throw Error('Sem catálogo');
      return storage.editSubscription({
        requestId: crypto.randomUUID(),
        subscriptionId: catalogue.value.services.at(-1)!.id,
        expectedRevision: 0,
        amountMinor: 999,
        name: 'Plano atual',
        accountId: 'demo-a',
        paymentKind: 'account',
        paymentId: 'demo-a',
        periodicity: 'monthly',
        nextExpectedOn: '2026-11-01',
        imageAction: 'keep',
        imagePng: null,
      });
    });
    expect(concurrent.ok).toBe(true);
    await form.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(form.getByRole('alert')).toContainText('A assinatura mudou');
    await expect(form.locator('[name="name"]')).toHaveValue('Rascunho');
    await form.getByRole('button', { name: 'Cancelar' }).click();
    await parent.getByRole('button', { name: 'Editar assinatura Plano atual' }).click();
    await expect(form.locator('[name="amount"]')).toHaveValue('9,99');
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11c revisão: select vertical, todos marcados, padrão e restauração', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page,
      parent = page.locator('fd-subscription-page');
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
    }));
    const trigger = parent.getByRole('button', { name: 'Filtros de assinaturas', exact: true });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const panel = page.getByRole('dialog', { name: 'Filtrar assinaturas', exact: true });
    await expect(panel).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const status = panel.getByRole('group', { name: 'Situação das assinaturas' }),
      frequency = panel.getByRole('group', { name: 'Periodicidade das assinaturas' }),
      payment = panel.getByRole('group', { name: 'Forma de pagamento das assinaturas' });
    await expect(status.getByRole('checkbox', { name: 'Ativas', exact: true })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: 'Todas', exact: true })).toHaveCount(0);
    await expect(panel.getByRole('checkbox')).toHaveCount(6);
    await expect(panel.locator('input:checked')).toHaveCount(5);
    await payment.getByRole('checkbox', { name: 'Conta', exact: true }).uncheck();
    await expect(parent.locator('.subscription-content')).toHaveCount(1);
    await expect(parent.locator('.service-name')).toHaveText('Netflix');
    await expect(panel).toBeVisible();
    await frequency.getByRole('checkbox', { name: 'Mensais', exact: true }).uncheck();
    await expect(parent.locator('.empty-services')).toBeVisible();
    await frequency.getByRole('checkbox', { name: 'Anuais', exact: true }).click();
    await expect(parent.locator('.service-name')).toHaveText('Netflix');
    await payment.getByRole('checkbox', { name: 'Conta', exact: true }).check();
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await expect(payment.getByRole('checkbox', { name: 'Cartão', exact: true })).toBeChecked();
    await status.getByRole('checkbox', { name: 'Inativas', exact: true }).check();
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await status.getByRole('checkbox', { name: 'Ativas', exact: true }).uncheck();
    await expect(parent.locator('.empty-services')).toBeVisible();
    await status.getByRole('checkbox', { name: 'Inativas', exact: true }).click();
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await expect(panel.locator('input:checked')).toHaveCount(6);
    const rows = await panel
      .getByRole('checkbox')
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));
    expect(rows.every((top, index) => index === 0 || top > rows[index - 1]!)).toBe(true);
    expect((await panel.boundingBox())!.width).toBeLessThan(250);
    await expect(trigger.locator('.filter-count')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/f11c-filter-wide.png' });
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    await openSubscriptionFilters(page);
    await parent.getByRole('heading', { name: 'Serviços', exact: true }).click();
    await expect(panel).toBeHidden();
    await parent.getByRole('button', { name: 'Selecionar Netflix', exact: true }).click();
    await openSubscriptionFilters(page);
    await parent.getByRole('button', { name: 'Restaurar filtros', exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(parent.locator('.selected-service')).toHaveCount(0);
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 109,79');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await openSubscriptionFilters(page);
    await expect(status.getByRole('checkbox', { name: 'Inativas', exact: true })).not.toBeChecked();
    const box = await panel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(934);
    await page.screenshot({ path: 'test-results/f11c-filter-narrow.png' });
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    expect(
      await page.evaluate(async () => ({
        demo: await window.finDesk!.storage.getDemo(),
        layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
      })),
    ).toEqual(baseline);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11c: painel com prévia, imagem local, cadastro idempotente sem cobrança e reabertura', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    let page = opened.page;
    const parent = page.locator('fd-subscription-page');
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
    }));
    await parent.getByRole('button', { name: 'Adicionar assinatura', exact: true }).click();
    const form = page.locator('fd-subscription-form');
    await form.getByRole('textbox', { name: 'Nome', exact: true }).fill('Meu Aplicativo');
    await form.getByRole('textbox', { name: 'Valor em BRL', exact: true }).fill('29,90');
    await form.locator('input[name="nextOn"]').fill('2026-11-01');
    await expect(form.locator('.subscription-preview')).toContainText('R$ 29,90');
    await form
      .getByRole('group', { name: 'Pagamento da nova assinatura' })
      .getByRole('button', { name: 'Cartão', exact: true })
      .click();
    const picker = form.getByLabel('Escolher imagem da assinatura');
    await picker.setInputFiles({
      name: 'invalida.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg/>'),
    });
    await expect(form.getByRole('alert')).toContainText('PNG ou JPG');
    await picker.setInputFiles({
      name: 'grande.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
    });
    await expect(form.getByRole('alert')).toContainText('até 5 MB');
    const jpeg = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 100;
      c.height = 50;
      c.getContext('2d')!.fillRect(0, 0, 100, 50);
      return c.toDataURL('image/jpeg').split(',')[1]!;
    });
    await picker.setInputFiles({
      name: 'foto.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(jpeg, 'base64'),
    });
    await expect(form.locator('.preview-image img')).toBeVisible();
    await form.getByRole('button', { name: 'Remover imagem', exact: true }).click();
    await expect(form.locator('.preview-image')).toHaveText('MA');
    await picker.setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: subscriptionImage(256, 128),
    });
    await expect(form.locator('.preview-image img')).toBeVisible();
    await parent.screenshot({ path: 'test-results/f11c-form-preview.png' });
    await form.getByRole('button', { name: 'Salvar assinatura', exact: true }).dblclick();
    await expect(form).toHaveCount(0);
    await expect(parent.locator('.subscription-content')).toHaveCount(4);
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 139,69');
    await expect(parent.locator('.charges-total')).toContainText('R$ 369,60');
    const card = parent.locator('[data-card-id]').filter({
      has: page.getByRole('button', { name: 'Selecionar Meu Aplicativo', exact: true }),
    });
    await expect
      .poll(() => card.locator('img').evaluate((img) => (img as HTMLImageElement).naturalWidth))
      .toBe(512);
    const current = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(current.ok).toBe(true);
    if (!current.ok || !baseline.demo.ok) throw Error('Snapshot indisponível');
    expect(current.value.facts.subscriptions.length).toBe(
      baseline.demo.value.facts.subscriptions.length + 1,
    );
    expect(current.value.facts.movements).toEqual(baseline.demo.value.facts.movements);
    expect(current.value.facts.purchases).toEqual(baseline.demo.value.facts.purchases);
    expect(await page.evaluate(() => window.finDesk!.storage.getSubscriptionCardsLayout())).toEqual(
      baseline.layout,
    );
    await parent.getByRole('button', { name: 'Expandir Meu Aplicativo', exact: true }).click();
    await expect(parent.locator('.subscription-charge')).toHaveCount(0);
    await expect(parent.locator('.price-point.expected')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    page = reopened.page;
    await expect(
      page.getByRole('button', { name: 'Selecionar Meu Aplicativo', exact: true }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page
          .locator('[data-card-id]')
          .filter({
            has: page.getByRole('button', { name: 'Selecionar Meu Aplicativo', exact: true }),
          })
          .locator('img')
          .evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBe(512);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11c: cancelar preserva dados, anual sem imagem, filtros/seleção e Ver assinatura com retorno', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page,
      parent = page.locator('fd-subscription-page');
    const before = await page.evaluate(() => window.finDesk!.storage.getDemo());
    await parent.getByRole('button', { name: 'Adicionar assinatura', exact: true }).click();
    await page.locator('fd-subscription-form input[name="name"]').fill('Não salvar');
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual(before);
    await page.getByRole('button', { name: 'Entre salários', exact: true }).click();
    await selectSubscriptionFilter(page, 'Periodicidade das assinaturas', 'Mensais');
    await parent.getByRole('button', { name: 'Selecionar Netflix', exact: true }).click();
    await parent.getByRole('button', { name: 'Adicionar assinatura', exact: true }).click();
    const form = page.locator('fd-subscription-form');
    await form.getByRole('textbox', { name: 'Nome', exact: true }).fill('Plano anual');
    await form.getByRole('textbox', { name: 'Valor em BRL', exact: true }).fill('120,00');
    await form
      .getByRole('group', { name: 'Periodicidade da nova assinatura' })
      .getByRole('button', { name: 'Anual', exact: true })
      .click();
    await form.locator('input[name="nextOn"]').fill('2026-11-02');
    await form
      .getByRole('group', { name: 'Pagamento da nova assinatura' })
      .getByRole('button', { name: 'Cartão', exact: true })
      .click();
    await expect(form.locator('.subscription-preview')).toContainText('R$ 10,00');
    await form.locator('select[name="accountId"]').selectOption('demo-u');
    await expect(form.locator('.subscription-preview')).toContainText('US$ 10,00');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 1000));
    await form.screenshot({ path: 'test-results/f11c-form-narrow.png' });
    await form.getByRole('button', { name: 'Salvar assinatura', exact: true }).click();
    await expect(parent.locator('.selected-service strong')).toHaveText(['Netflix']);
    await expect(parent.locator('.service-name')).not.toContainText(['Plano anual']);
    await parent.getByRole('button', { name: 'Ver assinatura', exact: true }).click();
    await expect(parent.locator('.selected-service strong')).toHaveText(['Plano anual']);
    await expect(parent.locator('.equivalent-total')).toContainText('US$ 10,00');
    await expect(parent.locator('.charges-total')).toContainText('—');
    await parent.getByRole('button', { name: 'Voltar à consulta anterior', exact: true }).click();
    await expect(parent.locator('.selected-service strong')).toHaveText(['Netflix']);
    await expect(page.getByRole('button', { name: 'Entre salários', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const filters = await openSubscriptionFilters(page);
    await expect(
      filters
        .getByRole('group', { name: 'Periodicidade das assinaturas' })
        .getByRole('checkbox', { name: 'Mensais', exact: true }),
    ).toBeChecked();
    await page.keyboard.press('Escape');
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11b: gráfico individual, previsão separada, dica/teclado/resize e consulta sem escrita', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page,
      parent = page.locator('fd-subscription-page');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
    }));
    await parent.getByRole('button', { name: 'Selecionar Netflix', exact: true }).click();
    await parent.getByRole('button', { name: 'Selecionar Serviço mensal', exact: true }).click();
    await expect(parent.locator('.charges-total')).toContainText('R$ 129,70');
    await parent.getByRole('button', { name: 'Expandir Netflix', exact: true }).click();
    const chart = parent.locator('fd-subscription-price-chart');
    await expect(chart.locator('.price-point')).toHaveCount(3);
    await expect(chart.locator('.price-point.expected')).toHaveCount(1);
    await expect(chart.locator('.price-comparison')).toContainText('+R$ 10,00');
    await expect(chart.locator('.price-comparison')).toContainText('+25,1%');
    const interaction = chart.locator('.price-interaction');
    await interaction.scrollIntoViewIfNeeded();
    await interaction.focus();
    await page.keyboard.press('Home');
    const tip = chart.getByRole('tooltip');
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('21/09/2026');
    await expect(tip).toContainText('R$ 39,90');
    await page.keyboard.press('End');
    await expect(tip).toContainText('21/11/2026');
    await expect(tip).toContainText('Prevista · fora das somas');
    await page.keyboard.press('ArrowLeft');
    await expect(tip).toContainText('21/10/2026');
    await expect(tip).toContainText('Compra no cartão');
    await expect
      .poll(async () => {
        const box = await tip.boundingBox(),
          dot = await chart.locator('.active-point').boundingBox();
        return !!box && !!dot && box.y + box.height <= dot.y;
      })
      .toBe(true);
    const point = await chart.locator('.price-point').nth(1).boundingBox();
    await page.mouse.move(point!.x + point!.width / 2, point!.y + point!.height / 2);
    const top = (await tip.boundingBox())!.y;
    await page.mouse.move(point!.x + point!.width / 2, point!.y + 30);
    await expect.poll(async () => (await tip.boundingBox())?.y).toBeCloseTo(top, 0);
    await page.screenshot({ path: 'test-results/f11b-price-tooltip.png' });
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await expect(chart).toBeVisible();
    await interaction.focus();
    await page.keyboard.press('End');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 1000));
    await expect(tip).toBeHidden();
    await expect
      .poll(() =>
        parent
          .locator('[data-card-id="subscription:sub-card"] .card-content')
          .evaluate(
            (node) =>
              getComputedStyle(node).overflowY === 'visible' &&
              node.scrollHeight <= node.clientHeight + 2,
          ),
      )
      .toBe(true);
    await interaction.scrollIntoViewIfNeeded();
    await interaction.focus();
    await page.keyboard.press('Home');
    await expect(tip).toBeVisible();
    await page.screenshot({ path: 'test-results/f11b-price-narrow.png' });
    await interaction.evaluate((node) =>
      node.dispatchEvent(new Event('scroll', { bubbles: true })),
    );
    await expect(tip).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(parent.locator('fd-subscription-price-chart')).toHaveCount(0);
    await expect(parent.locator('.selected-card')).toHaveCount(2);
    await parent.getByRole('button', { name: 'Expandir Serviço anual', exact: true }).click();
    await expect(chart.locator('.price-point')).toHaveCount(2);
    await expect(chart.locator('.price-comparison')).toHaveCount(0);
    await chart.locator('.price-interaction').scrollIntoViewIfNeeded();
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    await chart.locator('.price-interaction').focus();
    await page.keyboard.press('End');
    await expect(chart.getByRole('tooltip')).toContainText('R$ 239,90');
    await expect(chart.getByRole('tooltip')).toContainText('20/10/2027');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(parent.locator('fd-subscription-price-chart')).toHaveCount(0);
    await choose(page, 'Moeda', 'USD');
    await parent.getByRole('button', { name: 'Expandir Netflix', exact: true }).click();
    await expect(chart.locator('.price-comparison')).toContainText('US$ 2,00');
    await expect(chart.locator('.price-comparison')).toContainText('+25,1%');
    expect(
      await page.evaluate(async () => ({
        demo: await window.finDesk!.storage.getDemo(),
        layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
      })),
    ).toEqual(baseline);
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11a: três cards, filtros/conta/moeda e mês sem gerar cobranças ou gravar layout', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page,
      parent = page.locator('fd-subscription-page');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 109,79');
    await expect(parent.locator('.active-total strong')).toHaveText('3');
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
      general: await window.finDesk!.storage.getCardLayout(),
      invoices: await window.finDesk!.storage.getInvoiceCardsLayout(),
      commitments: await window.finDesk!.storage.getCommitmentCardsLayout(),
    }));
    await parent.screenshot({ path: 'test-results/f11a-catalogue-wide.png' });
    await selectSubscriptionFilter(page, 'Periodicidade das assinaturas', 'Anuais');
    await expect(parent.locator('.subscription-content')).toHaveCount(1);
    await expect(parent.locator('.service-price')).toContainText('R$ 239,90');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 19,99');
    await selectSubscriptionFilter(page, 'Periodicidade das assinaturas', 'Todas');
    await selectSubscriptionFilter(page, 'Forma de pagamento das assinaturas', 'Cartão');
    await expect(parent.locator('.service-name')).toHaveText('Netflix');
    await selectSubscriptionFilter(page, 'Situação das assinaturas', 'Inativas');
    await expect(parent.locator('.empty-services')).toBeVisible();
    await selectSubscriptionFilter(page, 'Situação das assinaturas', 'Ativas');
    await selectSubscriptionFilter(page, 'Forma de pagamento das assinaturas', 'Todas');
    await page.getByRole('button', { name: 'Expandir seleção do mês', exact: true }).click();
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await choose(page, 'Moeda', 'USD');
    await expect(parent.locator('.equivalent-total')).toContainText('US$ 21,96');
    await choose(page, 'Conta', 'demo-u');
    await expect(parent.locator('.empty-services')).toBeVisible();
    await choose(page, 'Conta', 'demo-a');
    await choose(page, 'Moeda', 'original');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        parent.evaluate((node) => {
          const cards = Array.from(node.querySelectorAll('[data-card-id]')).map((card) =>
            card.getBoundingClientRect(),
          );
          return (
            cards.length === 3 && cards[1]!.top > cards[0]!.top && cards[2]!.top > cards[1]!.top
          );
        }),
      )
      .toBe(true);
    await expect
      .poll(() =>
        parent
          .locator('[data-card-id]')
          .evaluateAll((nodes) =>
            nodes.every((node) => node.getBoundingClientRect().height <= 460),
          ),
      )
      .toBe(true);
    await parent
      .locator('[data-card-id="subscription:sub-conta"]')
      .screenshot({ path: 'test-results/f11a-catalogue-narrow.png' });
    expect(
      await page.evaluate(async () => ({
        demo: await window.finDesk!.storage.getDemo(),
        layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
        general: await window.finDesk!.storage.getCardLayout(),
        invoices: await window.finDesk!.storage.getInvoiceCardsLayout(),
        commitments: await window.finDesk!.storage.getCommitmentCardsLayout(),
      })),
    ).toEqual(baseline);
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11a revisão: seleção múltipla soma, restaura filtros sem gravar e gesto não seleciona', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page,
      parent = page.locator('fd-subscription-page');
    await expect(parent.locator('.charges-total')).toContainText('R$ 369,60');
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
    }));
    const netflix = parent.locator('[data-card-id="subscription:sub-card"]');
    expect(
      await netflix
        .locator('img')
        .evaluate(
          (image) =>
            (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0,
        ),
    ).toBe(true);
    const ratio = await netflix.evaluate(
      (node) =>
        node.querySelector('.service-art')!.getBoundingClientRect().width /
        node.querySelector('.service-overview')!.getBoundingClientRect().width,
    );
    expect(ratio).toBeCloseTo(0.4, 2);
    await netflix.locator('.service-visual').click();
    await expect(parent.locator('.summary-context')).toContainText('Netflix');
    await expect(parent.locator('.charges-total')).toContainText('R$ 89,80');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 49,90');
    await expect(netflix).toHaveClass(/selected-card/);
    await parent.screenshot({ path: 'test-results/f11a-selection-wide.png' });
    await netflix.locator('.service-visual').click();
    await expect(parent.locator('.charges-total')).toContainText('R$ 369,60');
    await parent.getByRole('button', { name: 'Selecionar Netflix', exact: true }).press('Enter');
    await expect(parent.locator('.charges-total')).toContainText('R$ 89,80');
    await parent.getByRole('button', { name: 'Todas as assinaturas', exact: true }).click();
    await parent.getByRole('button', { name: 'Selecionar Netflix', exact: true }).click();
    await parent.getByRole('button', { name: 'Selecionar Serviço mensal', exact: true }).click();
    await expect(parent.locator('.selected-service strong')).toHaveText([
      'Netflix',
      'Serviço mensal',
    ]);
    await expect(parent.locator('.charges-total')).toContainText('R$ 129,70');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 89,80');
    await expect(parent.locator('.active-total strong')).toHaveText('2');
    await expect(parent.locator('.selected-card')).toHaveCount(2);
    await parent.getByRole('button', { name: 'Selecionar Serviço anual', exact: true }).click();
    await expect(parent.locator('.charges-total')).toContainText('R$ 369,60');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 109,79');
    await expect(parent.locator('.selected-service strong')).toHaveText([
      'Netflix',
      'Serviço mensal',
      'Serviço anual',
    ]);
    await parent.screenshot({ path: 'test-results/f11a-multiple-selection-wide.png' });
    await parent
      .getByRole('button', { name: 'Desselecionar Serviço anual', exact: true })
      .press('Enter');
    await expect(parent.locator('.charges-total')).toContainText('R$ 129,70');
    await selectSubscriptionFilter(page, 'Forma de pagamento das assinaturas', 'Conta');
    await expect(parent.locator('.selected-service strong')).toHaveText(['Serviço mensal']);
    await expect(parent.locator('.charges-total')).toContainText('R$ 39,90');
    await selectSubscriptionFilter(page, 'Periodicidade das assinaturas', 'Mensais');
    await selectSubscriptionFilter(page, 'Situação das assinaturas', 'Todas');
    await parent.getByRole('button', { name: 'Restaurar filtros', exact: true }).click();
    await expect(parent.locator('.selected-service')).toHaveCount(0);
    await expect(parent.locator('.selected-card')).toHaveCount(0);
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await expect(parent.locator('.charges-total')).toContainText('R$ 369,60');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 109,79');
    const filters = await openSubscriptionFilters(page);
    await expect(
      filters
        .getByRole('group', { name: 'Situação das assinaturas' })
        .getByRole('checkbox', { name: 'Ativas', exact: true }),
    ).toBeChecked();
    for (const name of ['Periodicidade das assinaturas', 'Forma de pagamento das assinaturas'])
      for (const checkbox of await filters.getByRole('group', { name }).getByRole('checkbox').all())
        await expect(checkbox).toBeChecked();
    await page.keyboard.press('Escape');
    expect(
      await page.evaluate(async () => ({
        demo: await window.finDesk!.storage.getDemo(),
        layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
      })),
    ).toEqual(baseline);
    await parent.locator('[data-resize-id="subscription:sub-card"]').press('ArrowDown');
    await expect(netflix).not.toHaveClass(/selected-card/);
    await parent.getByRole('button', { name: 'Selecionar Netflix', exact: true }).click();
    await selectSubscriptionFilter(page, 'Forma de pagamento das assinaturas', 'Conta');
    await expect(parent.locator('.summary-context')).toContainText(
      'Todas as assinaturas no filtro',
    );
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11a: expansão com histórico observado, anual integral, teclado e rolagem na página', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    const page = opened.page,
      parent = page.locator('fd-subscription-page');
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await parent.getByRole('button', { name: 'Expandir Netflix', exact: true }).click();
    await expect(parent.locator('[data-card-id]:visible')).toHaveCount(1);
    await expect(parent.locator('.subscription-charge')).toHaveCount(2);
    await expect(parent.locator('.subscription-charge').first()).toContainText('R$ 49,90');
    await expect(parent.locator('.subscription-charge').first()).toContainText('21/10/2026');
    await expect(parent.locator('.subscription-charge').first()).toContainText('10/11/2026');
    await expect(parent.locator('.subscription-charge').last()).toContainText('R$ 39,90');
    await parent.screenshot({ path: 'test-results/f11a-netflix-expanded.png' });
    await page.keyboard.press('Escape');
    await expect(parent.locator('[data-card-id]:visible')).toHaveCount(3);
    await parent.getByRole('button', { name: 'Expandir Serviço anual', exact: true }).click();
    await expect(parent.locator('.subscription-charge')).toHaveCount(1);
    await expect(parent.locator('.subscription-charge')).toContainText('R$ 239,90');
    await expect(parent.locator('[data-card-id]:visible .service-facts')).toContainText(
      '20/10/2027',
    );
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        parent
          .locator('[data-card-id="subscription:sub-anual"] .card-content')
          .evaluate(
            (node) =>
              getComputedStyle(node).overflowY === 'visible' &&
              node.scrollHeight <= node.clientHeight + 2,
          ),
      )
      .toBe(true);
    await parent.screenshot({ path: 'test-results/f11a-annual-narrow.png' });
    await page.keyboard.press('Escape');
    expect(
      (await page.evaluate(() => window.finDesk!.storage.getSubscriptionCardsLayout())).ok,
    ).toBe(true);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F11a: organiza/redimensiona com filtro, preserva ocultos, repete falha e reabre layout', async () => {
  test.setTimeout(90_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const opened = await launch(profile);
    app = opened.app;
    let page = opened.page;
    const parent = page.locator('fd-subscription-page');
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await selectSubscriptionFilter(page, 'Periodicidade das assinaturas', 'Anuais');
    await parent.locator('[data-resize-id="subscription:sub-anual"]').press('ArrowDown');
    await expect
      .poll(async () => {
        const result = await page.evaluate(() =>
          window.finDesk!.storage.getSubscriptionCardsLayout(),
        );
        return result.ok
          ? result.value?.cards.find((card) => card.id === 'subscription:sub-anual')?.rows
          : 0;
      })
      .toBe(4);
    const saved = await page.evaluate(() => window.finDesk!.storage.getSubscriptionCardsLayout());
    if (!saved.ok) throw Error(saved.error.message);
    expect(
      saved.value?.cards
        .filter((card) => card.id !== 'subscription:sub-anual')
        .every((card) => card.rows === 3.75),
    ).toBe(true);
    await selectSubscriptionFilter(page, 'Periodicidade das assinaturas', 'Todas');
    await selectSubscriptionFilter(page, 'Forma de pagamento das assinaturas', 'Conta');
    await parent.locator('[data-focus-id="subscription:sub-anual"]').press('Home');
    await expect
      .poll(async () => {
        const result = await page.evaluate(() =>
          window.finDesk!.storage.getSubscriptionCardsLayout(),
        );
        return result.ok ? result.value?.cards.map((card) => card.id) : [];
      })
      .toEqual(['subscription:sub-anual', 'subscription:sub-conta', 'subscription:sub-card']);
    const annualBox = (await parent
      .locator('[data-card-id="subscription:sub-anual"]')
      .boundingBox())!;
    const monthlyBox = (await parent
      .locator('[data-card-id="subscription:sub-conta"]')
      .boundingBox())!;
    await page.mouse.move(annualBox.x + 120, annualBox.y + 100);
    await page.mouse.down();
    await page.mouse.move(monthlyBox.x + monthlyBox.width / 2, monthlyBox.y + 100, { steps: 10 });
    await page.mouse.up();
    await expect
      .poll(async () => {
        const result = await page.evaluate(() =>
          window.finDesk!.storage.getSubscriptionCardsLayout(),
        );
        return result.ok ? result.value?.cards.map((card) => card.id) : [];
      })
      .toEqual(['subscription:sub-conta', 'subscription:sub-anual', 'subscription:sub-card']);
    const db = new DatabaseSync(join(profile, 'storage', 'preferences.sqlite'));
    try {
      db.exec(
        "CREATE TRIGGER fail_subscriptions_layout BEFORE UPDATE ON preferences WHEN NEW.key='layout.finance-subscriptions.v1' BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
      );
      await parent.locator('[data-resize-id="subscription:sub-anual"]').press('ArrowDown');
      await expect(parent.getByRole('alert')).toContainText('Não foi possível salvar');
      db.exec('DROP TRIGGER fail_subscriptions_layout');
      await parent.getByRole('button', { name: 'Tentar salvar novamente', exact: true }).click();
      await expect(parent.getByRole('alert')).toHaveCount(0);
    } finally {
      db.close();
    }
    const finalLayout = await page.evaluate(() =>
      window.finDesk!.storage.getSubscriptionCardsLayout(),
    );
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    page = reopened.page;
    await expect(page.locator('fd-subscription-page .subscription-content')).toHaveCount(3);
    expect(await page.evaluate(() => window.finDesk!.storage.getSubscriptionCardsLayout())).toEqual(
      finalLayout,
    );
    await page.getByRole('button', { name: 'Restaurar layout', exact: true }).click();
    await page.getByRole('button', { name: 'Restaurar layout?', exact: true }).click();
    await expect
      .poll(async () => {
        const result = await page.evaluate(() =>
          window.finDesk!.storage.getSubscriptionCardsLayout(),
        );
        return result.ok ? result.value?.cards.map((card) => card.id) : [];
      })
      .toEqual(['subscription:sub-conta', 'subscription:sub-anual', 'subscription:sub-card']);
  } finally {
    await app?.close();
    await clean(profile);
  }
});
