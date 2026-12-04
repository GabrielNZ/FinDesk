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
    await parent
      .getByRole('group', { name: 'Periodicidade das assinaturas' })
      .getByRole('button', { name: 'Anuais', exact: true })
      .click();
    await expect(parent.locator('.subscription-content')).toHaveCount(1);
    await expect(parent.locator('.service-price')).toContainText('R$ 239,90');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 19,99');
    await parent
      .getByRole('group', { name: 'Periodicidade das assinaturas' })
      .getByRole('button', { name: 'Todas', exact: true })
      .click();
    await parent
      .getByRole('group', { name: 'Forma de pagamento das assinaturas' })
      .getByRole('button', { name: 'Cartão', exact: true })
      .click();
    await expect(parent.locator('.service-name')).toHaveText('Netflix');
    await parent
      .getByRole('group', { name: 'Situação das assinaturas' })
      .getByRole('button', { name: 'Inativas', exact: true })
      .click();
    await expect(parent.locator('.empty-services')).toBeVisible();
    await parent
      .getByRole('group', { name: 'Situação das assinaturas' })
      .getByRole('button', { name: 'Ativas', exact: true })
      .click();
    await parent
      .getByRole('group', { name: 'Forma de pagamento das assinaturas' })
      .getByRole('button', { name: 'Todas', exact: true })
      .click();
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
    await parent
      .getByRole('group', { name: 'Forma de pagamento das assinaturas' })
      .getByRole('button', { name: 'Conta', exact: true })
      .click();
    await expect(parent.locator('.selected-service strong')).toHaveText(['Serviço mensal']);
    await expect(parent.locator('.charges-total')).toContainText('R$ 39,90');
    await parent
      .getByRole('group', { name: 'Periodicidade das assinaturas' })
      .getByRole('button', { name: 'Mensais', exact: true })
      .click();
    await parent
      .getByRole('group', { name: 'Situação das assinaturas' })
      .getByRole('button', { name: 'Todas', exact: true })
      .click();
    await parent.getByRole('button', { name: 'Restaurar filtros', exact: true }).click();
    await expect(parent.locator('.selected-service')).toHaveCount(0);
    await expect(parent.locator('.selected-card')).toHaveCount(0);
    await expect(parent.locator('.subscription-content')).toHaveCount(3);
    await expect(parent.locator('.charges-total')).toContainText('R$ 369,60');
    await expect(parent.locator('.equivalent-total')).toContainText('R$ 109,79');
    await expect(
      parent
        .getByRole('group', { name: 'Situação das assinaturas' })
        .getByRole('button', { name: 'Ativas', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    for (const name of ['Periodicidade das assinaturas', 'Forma de pagamento das assinaturas'])
      await expect(
        parent.getByRole('group', { name }).getByRole('button', { name: 'Todas', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
    expect(
      await page.evaluate(async () => ({
        demo: await window.finDesk!.storage.getDemo(),
        layout: await window.finDesk!.storage.getSubscriptionCardsLayout(),
      })),
    ).toEqual(baseline);
    await parent.locator('[data-resize-id="subscription:sub-card"]').press('ArrowDown');
    await expect(netflix).not.toHaveClass(/selected-card/);
    await parent.getByRole('button', { name: 'Selecionar Netflix', exact: true }).click();
    await parent
      .getByRole('group', { name: 'Forma de pagamento das assinaturas' })
      .getByRole('button', { name: 'Conta', exact: true })
      .click();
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
    await parent
      .getByRole('group', { name: 'Periodicidade das assinaturas' })
      .getByRole('button', { name: 'Anuais', exact: true })
      .click();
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
    await parent
      .getByRole('group', { name: 'Periodicidade das assinaturas' })
      .getByRole('button', { name: 'Todas', exact: true })
      .click();
    await parent
      .getByRole('group', { name: 'Forma de pagamento das assinaturas' })
      .getByRole('button', { name: 'Conta', exact: true })
      .click();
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
