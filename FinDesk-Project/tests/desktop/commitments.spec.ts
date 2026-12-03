import {
  test,
  expect,
  _electron as electron,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CivilDate } from '../../domain/civil-date';

test('F10i: histórico conhecido, dica móvel, teclado, moeda e adaptação sem escrita', async () => {
  test.setTimeout(90_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const launched = await launch(profile);
    app = launched.app;
    const page = launched.page,
      parent = page.locator('fd-commitment-page');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getCommitmentCardsLayout(),
    }));
    await parent.locator('[data-calendar-date="2026-10-15"]').click();
    const info = parent.locator('fd-commitment-detail'),
      chart = info.locator('fd-commitment-history-chart');
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    await expect(chart.locator('.chart-summary strong')).toHaveText('R$ 1.030,00');
    await expect(chart).toContainText('10 pagamentos · 15/11/2025 — 15/10/2026');
    await expect(chart.locator('.gap-band')).toHaveCount(1);
    const plot = chart.locator('svg');
    await plot.scrollIntoViewIfNeeded();
    const box = (await plot.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.5);
    const tip = chart.getByRole('tooltip');
    await expect(tip).toBeVisible();
    const first = (await tip.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.8, box.y + 5);
    await expect(tip).toContainText('Sem registros: 01/08/2026 — 30/09/2026');
    await expect(tip).toHaveAttribute('popover', 'manual');
    await expect.poll(() => tip.evaluate((node) => node.matches(':popover-open'))).toBe(true);
    await page.screenshot({ path: 'test-results/f10i-tooltip-wide.png' });
    await expect.poll(async () => (await tip.boundingBox())!.x).toBeGreaterThan(first.x);
    expect(
      await tip.evaluate((node) => {
        const tip = node.getBoundingClientRect(),
          reference = node
            .closest('fd-commitment-history-chart')!
            .querySelector('.active-point')!
            .getBoundingClientRect();
        return (
          tip.left >= 7 &&
          tip.right <= document.documentElement.clientWidth - 7 &&
          tip.top >= 7 &&
          Math.abs(tip.bottom - (reference.top + reference.height / 2 - 14)) < 1 &&
          getComputedStyle(node).position === 'fixed'
        );
      }),
    ).toBe(true);
    const floating = (await tip.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.8, box.y + 35);
    await expect.poll(async () => (await tip.boundingBox())!.y).toBeCloseTo(floating.y, 0);
    await page.mouse.move(box.x + box.width - 1, box.y + 5);
    await expect
      .poll(() =>
        tip.evaluate(
          (node) => node.getBoundingClientRect().right <= document.documentElement.clientWidth - 7,
        ),
      )
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await chart.locator('figure').focus();
    await page.keyboard.press('Home');
    await expect(tip).toContainText('15/11/2025');
    await page.keyboard.press('End');
    await expect(tip).toContainText('15/10/2026');
    await expect(tip).toContainText('R$ 1.030,00');
    await chart.locator('figure').dispatchEvent('pointerleave');
    await expect(tip).toHaveCount(0);
    await page.keyboard.press('Home');
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(info.locator('.commitment-value')).toHaveText('R$ 120,00');
    await panel.screenshot({ path: 'test-results/f10i-cumulative-wide.png' });
    await chart.getByRole('button', { name: 'Por pagamento', exact: true }).click();
    await expect(chart.locator('.chart-summary strong')).toHaveText('R$ 120,00');
    await expect(chart.locator('.history-area')).toHaveCount(0);
    await chart.locator('figure').focus();
    await page.keyboard.press('Home');
    await expect(chart.locator('.chart-summary strong')).toHaveText('R$ 100,00');
    await page.screenshot({ path: 'test-results/f10i-tooltip-payment.png' });
    await choose(page, 'Moeda', 'USD');
    await expect(chart.locator('.chart-summary strong')).toHaveText('US$ 24,00');
    await chart.getByRole('button', { name: 'Acumulado', exact: true }).click();
    await expect(chart.locator('.chart-summary strong')).toHaveText('US$ 206,00');
    await choose(page, 'Moeda', 'original');
    const compactHeight = await chart
      .locator('.chart-surface')
      .evaluate((node) => node.clientHeight);
    await info.getByRole('button', { name: 'Expandir detalhes', exact: true }).click();
    await expect(
      info.getByRole('button', { name: 'Recolher detalhes', exact: true }),
    ).toBeVisible();
    await info.getByRole('button', { name: 'Recolher detalhes', exact: true }).click();
    await expect
      .poll(() => chart.locator('.chart-surface').evaluate((node) => node.clientHeight))
      .toBe(compactHeight);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        panel
          .locator('.card-content')
          .evaluate(
            (node) =>
              node.scrollHeight <= node.clientHeight + 2 &&
              getComputedStyle(node).overflowY === 'visible',
          ),
      )
      .toBe(true);
    await expect
      .poll(() =>
        chart.evaluate(
          (node) =>
            node.getBoundingClientRect().right <=
            node.closest('.card-shell')!.getBoundingClientRect().right + 1,
        ),
      )
      .toBe(true);
    await panel.screenshot({ path: 'test-results/f10i-cumulative-narrow.png' });
    await chart.getByRole('button', { name: 'Por pagamento', exact: true }).click();
    await panel.screenshot({ path: 'test-results/f10i-payment-narrow.png' });
    await plot.scrollIntoViewIfNeeded();
    const narrow = (await plot.boundingBox())!;
    await page.mouse.move(narrow.x + narrow.width / 2, narrow.y + 20);
    await expect(tip).toBeVisible();
    await page.mouse.wheel(0, -80);
    await expect(tip).toHaveCount(0);
    await plot.scrollIntoViewIfNeeded();
    const beforeResize = (await plot.boundingBox())!;
    await page.mouse.move(beforeResize.x + beforeResize.width / 2, beforeResize.y + 20);
    await expect(tip).toBeVisible();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1000, 950));
    await expect(tip).toHaveCount(0);
    await parent.locator('[data-pending-id="bill:commitment-previous-demo"]').click();
    await expect(chart).toHaveCount(0);
    const after = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getCommitmentCardsLayout(),
    }));
    expect(after).toEqual(baseline);
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10i: resize cresce e diminui o gráfico sem reter altura do foco temporário', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const launched = await launch(profile);
    app = launched.app;
    const page = launched.page,
      parent = page.locator('fd-commitment-page');
    await parent.locator('[data-calendar-date="2026-10-15"]').click();
    const chart = parent.locator('fd-commitment-history-chart');
    const initial = await chart.locator('.chart-surface').evaluate((node) => node.clientHeight);
    const handle = parent.locator('[data-resize-id="commitment-agenda"]');
    await handle.focus();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('ArrowDown');
      await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    }
    await expect
      .poll(() => chart.locator('.chart-surface').evaluate((node) => node.clientHeight))
      .toBeGreaterThan(initial + 50);
    const point = chart.locator('.record-point').first();
    const box = (await point.boundingBox())!;
    expect(Math.abs(box.width - box.height)).toBeLessThan(0.1);
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('ArrowUp');
      await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    }
    await expect
      .poll(() => chart.locator('.chart-surface').evaluate((node) => node.clientHeight))
      .toBe(initial);
    await expect(chart.locator('.chart-summary strong')).toHaveText('R$ 1.030,00');
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10i: gráfico alinha ao calendário, ausência compacta sem gravar e resize manual preservado', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const launched = await launch(profile);
    app = launched.app;
    const page = launched.page,
      parent = page.locator('fd-commitment-page');
    const calendar = parent.locator('[data-card-id="commitment-calendar"]');
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      layout: await window.finDesk!.storage.getCommitmentCardsLayout(),
    }));
    await parent.locator('[data-calendar-date="2026-10-15"]').click();
    await expect
      .poll(async () =>
        Math.abs((await calendar.boundingBox())!.height - (await panel.boundingBox())!.height),
      )
      .toBeLessThan(2);
    await expect(panel).not.toContainText('Há intervalos sem registros');
    await panel.screenshot({ path: 'test-results/f10i-height-with-chart.png' });
    await parent.locator('[data-calendar-date="2026-10-10"]').click();
    await expect(panel.locator('.commitment-value')).toHaveText('R$ 260,00');
    await expect.poll(async () => (await panel.boundingBox())!.height).toBeLessThan(380);
    await panel.screenshot({ path: 'test-results/f10i-height-without-chart.png' });
    expect(
      await page.evaluate(async () => ({
        demo: await window.finDesk!.storage.getDemo(),
        layout: await window.finDesk!.storage.getCommitmentCardsLayout(),
      })),
    ).toEqual(baseline);
    const initialHeight = (await panel.boundingBox())!.height;
    const handle = panel.locator('.resize-handle');
    const corner = (await handle.boundingBox())!;
    await page.mouse.move(corner.x + corner.width - 4, corner.y + corner.height - 4);
    await page.mouse.down();
    await page.mouse.move(corner.x + corner.width - 4, corner.y + corner.height + 46, { steps: 4 });
    await expect
      .poll(async () => (await panel.boundingBox())!.height)
      .toBeGreaterThan(initialHeight + 30);
    expect((await panel.boundingBox())!.height).toBeLessThan(initialHeight + 70);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect
      .poll(async () => (await panel.boundingBox())!.height)
      .toBeCloseTo(initialHeight, 0);
    await handle.focus();
    await page.keyboard.press('ArrowDown');
    await expect
      .poll(async () => (await panel.boundingBox())!.height)
      .toBeGreaterThan(initialHeight + 10);
    const adjusted = (await panel.boundingBox())!.height;
    await parent.locator('[data-calendar-date="2026-10-15"]').click();
    await expect(panel.locator('fd-commitment-history-chart')).toBeVisible();
    await parent.locator('[data-calendar-date="2026-10-10"]').click();
    await expect.poll(async () => (await panel.boundingBox())!.height).toBeCloseTo(adjusted, 0);
    expect(await page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual(baseline.demo);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

async function pauseScenario(page: Page) {
  const initial = await page.evaluate(async () => {
    const made = await window.finDesk!.storage.createCommitmentSeries({
      requestId: crypto.randomUUID(),
      accountId: 'demo-a',
      name: 'Recorrência para pausar',
      amountMinor: 90000,
      firstOn: '2026-11-05' as CivilDate,
      until: null,
      frequency: 'monthly',
      destination: 'Destino fictício',
      categoryId: 'casa',
    });
    if (!made.ok) throw new Error(made.error.message);
    const id = made.value.snapshot.facts.commitmentSeries!.at(-1)!.id;
    const draft = await window.finDesk!.storage.getCommitmentPayment(`recurring:${id}:2026-12-05`);
    if (!draft.ok) throw new Error(draft.error.message);
    const paid = await window.finDesk!.storage.registerCommitmentPayment({
      requestId: crypto.randomUUID(),
      commitmentId: draft.value.commitmentId,
      expectedToken: draft.value.token,
      payment: { mode: 'new', on: '2026-10-29' as CivilDate, categoryId: 'casa' },
    });
    if (!paid.ok) throw new Error(paid.error.message);
    return { id, snapshot: paid.value.snapshot };
  });
  await page.reload();
  await page.locator('.manage-series-list').click();
  await page
    .locator('fd-commitment-series-manager')
    .getByRole('button', { name: /Recorrência para pausar/ })
    .click();
  return initial;
}

test('F10h: data/confirmar, erro preserva campo, pausa/retomada sem acúmulo e painel estreito', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const launched = await launch(profile);
    app = launched.app;
    const page = launched.page,
      parent = page.locator('fd-commitment-page'),
      manager = parent.locator('fd-commitment-series-manager');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const initial = await pauseScenario(page);
    await manager.getByRole('button', { name: 'Pausar previsões', exact: true }).click();
    await expect(manager.locator('[name="seriesPauseOn"]')).toBeFocused();
    await expect(manager.locator('[name="seriesPauseOn"]')).toHaveAttribute('min', '2026-10-29');
    await manager.locator('[name="seriesPauseOn"]').fill('2026-11-01');
    await manager.getByRole('button', { name: 'Revisar pausa', exact: true }).click();
    await expect(manager.locator('.pause-confirmation h3')).toBeFocused();
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    await panel.screenshot({ path: 'test-results/f10h-pause-wide.png' });
    await page.keyboard.press('Escape');
    await expect(manager.locator('[name="seriesPauseOn"]')).toBeFocused();
    expect(await page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual({
      ok: true,
      value: initial.snapshot,
    });
    await manager.getByRole('button', { name: 'Revisar pausa', exact: true }).click();
    const db = new DatabaseSync(join(profile, 'storage', 'demo.sqlite'));
    try {
      db.exec(
        "CREATE TRIGGER fail_pause_ui BEFORE INSERT ON commitment_series_changes BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
      );
      await manager.getByRole('button', { name: 'Confirmar pausa', exact: true }).click();
      await expect(manager.getByRole('alert')).toBeVisible();
      await expect(manager.locator('[name="seriesPauseOn"]')).toHaveValue('2026-11-01');
      db.exec('DROP TRIGGER fail_pause_ui');
    } finally {
      db.close();
    }
    await manager.getByRole('button', { name: 'Confirmar pausa', exact: true }).click();
    await expect(manager.getByRole('status')).toContainText('Pausa registrada');
    await expect(manager.locator('.pause-note')).toContainText('Pausa programada: 01/11/2026');
    await manager.getByRole('button', { name: 'Retomar previsões', exact: true }).click();
    await manager.locator('[name="seriesPauseOn"]').fill('2027-02-01');
    await expect(manager).toContainText('Próximo vencimento previsto após a ação: 05/02/2027');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        manager.evaluate((node) => {
          const box = node.getBoundingClientRect(),
            card = node.closest('.card-shell')!.getBoundingClientRect();
          return box.bottom <= card.bottom + 1 && box.right <= card.right + 1;
        }),
      )
      .toBe(true);
    await manager.getByRole('button', { name: 'Revisar retomada', exact: true }).click();
    await panel.screenshot({ path: 'test-results/f10h-resume-narrow.png' });
    await manager.getByRole('button', { name: 'Confirmar retomada', exact: true }).click();
    await expect(manager.getByRole('status')).toContainText('Retomada registrada');
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    if (!after.ok) throw new Error(after.error.message);
    expect(after.value.facts.movements).toEqual(initial.snapshot.facts.movements);
    expect(after.value.facts.commitments).toEqual(initial.snapshot.facts.commitments);
    await manager.getByRole('button', { name: 'Ver todas as recorrências', exact: true }).click();
    await expect(manager.locator('.series-entry')).toContainText('retomada em 01/02/2027');
    await panel.screenshot({ path: 'test-results/f10h-catalogue.png' });
    expect(errors).toEqual([]);
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    await reopened.page.locator('.manage-series-list').click();
    await expect(reopened.page.locator('.series-entry')).toContainText('retomada em 01/02/2027');
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10h: desfazer pausa futura e encerrar pausada preserva pago e remoção de vínculo', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const launched = await launch(profile);
    app = launched.app;
    const page = launched.page,
      parent = page.locator('fd-commitment-page'),
      manager = parent.locator('fd-commitment-series-manager');
    const initial = await pauseScenario(page);
    await manager.getByRole('button', { name: 'Pausar previsões', exact: true }).click();
    await manager.locator('[name="seriesPauseOn"]').fill('2026-11-01');
    await manager.getByRole('button', { name: 'Revisar pausa', exact: true }).click();
    await manager.getByRole('button', { name: 'Confirmar pausa', exact: true }).click();
    await manager.getByRole('button', { name: 'Retomar previsões', exact: true }).click();
    await expect(manager.locator('[name="seriesPauseOn"]')).toHaveValue('2026-11-01');
    await manager.getByRole('button', { name: 'Revisar retomada', exact: true }).click();
    await manager.getByRole('button', { name: 'Confirmar retomada', exact: true }).click();
    await expect(manager.locator('.pause-note')).toContainText('Pausa desfeita em 01/11/2026');
    await manager.getByRole('button', { name: 'Pausar previsões', exact: true }).click();
    await manager.locator('[name="seriesPauseOn"]').fill('2026-11-01');
    await manager.getByRole('button', { name: 'Revisar pausa', exact: true }).click();
    await manager.getByRole('button', { name: 'Confirmar pausa', exact: true }).click();
    await manager.getByRole('button', { name: 'Encerrar recorrência', exact: true }).click();
    await manager.locator('[name="seriesUntil"]').fill('2026-11-30');
    await manager.getByRole('button', { name: 'Revisar encerramento', exact: true }).click();
    await manager.getByRole('button', { name: 'Confirmar encerramento', exact: true }).click();
    await expect(
      manager.getByRole('button', { name: 'Retomar previsões', exact: true }),
    ).toHaveCount(0);
    await manager.getByRole('button', { name: 'Fechar recorrências', exact: true }).click();
    await expect(parent.locator('.manage-series-list')).toBeFocused();
    await page.getByRole('button', { name: 'Expandir seleção do mês', exact: true }).click();
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    await parent.locator('[data-calendar-date="2026-12-05"]').click();
    const info = parent.locator('fd-commitment-detail');
    await expect(info.locator('.status')).toHaveText('Pago');
    await info.getByRole('button', { name: 'Corrigir vínculo', exact: true }).click();
    const correction = parent.locator('fd-commitment-payment-correction-form');
    await correction.getByRole('button', { name: 'Remover vínculo', exact: true }).click();
    await correction.getByRole('button', { name: 'Confirmar remoção', exact: true }).click();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 900,00');
    await expect(info).toContainText('Valor registrado para este vencimento');
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok && after.value.facts.movements).toEqual(initial.snapshot.facts.movements);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10g: edição futura no painel, cancelamento, erro sem perda, card estreito e reabertura', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const launched = await launch(profile);
    app = launched.app;
    const page = launched.page,
      parent = page.locator('fd-commitment-page'),
      info = parent.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const setup = await page.evaluate(async () => {
      const result = await window.finDesk!.storage.createCommitmentSeries({
        requestId: crypto.randomUUID(),
        accountId: 'demo-a',
        name: 'Recorrência gerenciável',
        amountMinor: 9000,
        firstOn: '2026-10-29' as CivilDate,
        until: null,
        frequency: 'monthly',
        destination: 'Destino original',
        categoryId: 'casa',
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    });
    await page.reload();
    await parent.locator('[data-calendar-date="2026-10-29"]').click();
    await info.getByRole('button', { name: 'Gerenciar recorrência', exact: true }).click();
    const manager = parent.locator('fd-commitment-series-manager');
    await expect(manager.locator('.series-value')).toHaveText('R$ 90,00');
    await manager
      .getByRole('button', { name: 'Alterar próximos vencimentos', exact: true })
      .click();
    await expect(manager.locator('[name="seriesFrom"]')).toBeFocused();
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual({
      ok: true,
      value: setup.snapshot,
    });
    await manager
      .getByRole('button', { name: 'Alterar próximos vencimentos', exact: true })
      .click();
    await manager.locator('[name="seriesFrom"]').fill('2026-11-29');
    await manager.locator('[name="seriesName"]').fill('Recorrência revisada');
    await manager.locator('[name="seriesAmount"]').fill('95,00');
    await manager.locator('[name="seriesDestination"]').fill('Destino revisado');
    await manager.locator('[name="seriesCategory"]').selectOption('');
    const db = new DatabaseSync(join(profile, 'storage', 'demo.sqlite'));
    try {
      db.exec(
        "CREATE TRIGGER fail_series_ui BEFORE INSERT ON commitment_series_changes BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
      );
      await manager.getByRole('button', { name: 'Salvar alteração', exact: true }).click();
      await expect(manager.getByRole('alert')).toBeVisible();
      await expect(manager.locator('[name="seriesAmount"]')).toHaveValue('95,00');
      db.exec('DROP TRIGGER fail_series_ui');
    } finally {
      db.close();
    }
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    await panel.screenshot({ path: 'test-results/f10g-edit-wide.png' });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        manager.evaluate((node) => {
          const content = node.getBoundingClientRect(),
            card = node.closest('.card-shell')!.getBoundingClientRect();
          return content.bottom <= card.bottom + 1 && content.right <= card.right + 1;
        }),
      )
      .toBe(true);
    await panel.screenshot({ path: 'test-results/f10g-edit-narrow.png' });
    await manager.getByRole('button', { name: 'Salvar alteração', exact: true }).click();
    await expect(manager.getByRole('status')).toContainText('Alteração salva');
    await manager.getByRole('button', { name: 'Fechar recorrências', exact: true }).click();
    await expect(
      info.getByRole('button', { name: 'Gerenciar recorrência', exact: true }),
    ).toBeFocused();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 90,00');
    await page.getByRole('button', { name: 'Expandir seleção do mês', exact: true }).click();
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    await parent.locator('[data-calendar-date="2026-11-29"]').click();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 95,00');
    await expect(info).toContainText('Destino revisado');
    await expect(info).toContainText('Sem categoria');
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok && after.value.facts.movements).toEqual(setup.snapshot.facts.movements);
    expect(errors).toEqual([]);
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    await reopened.page.locator('.manage-series-list').click();
    await expect(reopened.page.locator('.series-catalogue')).toContainText('Recorrência revisada');
    await expect(reopened.page.locator('.series-catalogue')).toContainText('R$ 95,00');
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10g/D198: encerramento confirmado preserva pago adiantado e remoção conserva compromisso', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const launched = await launch(profile);
    app = launched.app;
    const page = launched.page,
      parent = page.locator('fd-commitment-page'),
      info = parent.locator('fd-commitment-detail');
    const setup = await page.evaluate(async () => {
      const made = await window.finDesk!.storage.createCommitmentSeries({
        requestId: crypto.randomUUID(),
        accountId: 'demo-a',
        name: 'Recorrência para encerrar',
        amountMinor: 90000,
        firstOn: '2026-11-06' as CivilDate,
        until: null,
        frequency: 'monthly',
        destination: null,
        categoryId: 'casa',
      });
      if (!made.ok) throw new Error(made.error.message);
      const id = made.value.snapshot.facts.commitmentSeries!.at(-1)!.id;
      const draft = await window.finDesk!.storage.getCommitmentPayment(
        `recurring:${id}:2026-12-06`,
      );
      if (!draft.ok) throw new Error(draft.error.message);
      const paid = await window.finDesk!.storage.registerCommitmentPayment({
        requestId: crypto.randomUUID(),
        commitmentId: draft.value.commitmentId,
        expectedToken: draft.value.token,
        payment: { mode: 'new', on: '2026-10-29' as CivilDate, categoryId: 'casa' },
      });
      if (!paid.ok) throw new Error(paid.error.message);
      return { id, paid: paid.value };
    });
    await page.reload();
    await parent.locator('.manage-series-list').click();
    const manager = parent.locator('fd-commitment-series-manager');
    await expect(manager.locator('.series-entry')).toHaveCount(1);
    await parent
      .locator('[data-card-id="commitment-agenda"]')
      .screenshot({ path: 'test-results/f10g-catalogue-aligned.png' });
    await manager.getByRole('button', { name: /Recorrência para encerrar/ }).click();
    await manager.getByRole('button', { name: 'Encerrar recorrência', exact: true }).click();
    await manager.locator('[name="seriesUntil"]').fill('2026-11-30');
    await manager.getByRole('button', { name: 'Revisar encerramento', exact: true }).click();
    await expect(manager.locator('.end-confirmation h3')).toBeFocused();
    await parent
      .locator('[data-card-id="commitment-agenda"]')
      .screenshot({ path: 'test-results/f10g-end-confirmation.png' });
    await page.keyboard.press('Escape');
    await expect(manager.locator('[name="seriesUntil"]')).toBeFocused();
    await expect(manager.locator('.end-confirmation')).toHaveCount(0);
    const untouched = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(untouched).toEqual({ ok: true, value: setup.paid.snapshot });
    await manager.getByRole('button', { name: 'Revisar encerramento', exact: true }).click();
    await manager.getByRole('button', { name: 'Confirmar encerramento', exact: true }).click();
    await expect(manager.getByRole('status')).toContainText('Encerramento registrado');
    await expect(
      manager.getByRole('button', { name: 'Encerrar recorrência', exact: true }),
    ).toBeDisabled();
    await manager.getByRole('button', { name: 'Fechar recorrências', exact: true }).click();
    await page.getByRole('button', { name: 'Expandir seleção do mês', exact: true }).click();
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    await parent.locator('[data-calendar-date="2026-12-06"]').click();
    await expect(info.locator('.status')).toHaveText('Pago');
    await info.getByRole('button', { name: 'Corrigir vínculo', exact: true }).click();
    const correction = parent.locator('fd-commitment-payment-correction-form');
    await correction.getByRole('button', { name: 'Remover vínculo', exact: true }).click();
    await correction.getByRole('button', { name: 'Confirmar remoção', exact: true }).click();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 900,00');
    await expect(info).toContainText('Valor registrado para este vencimento');
    await expect(info.locator('.status')).toHaveText('A vencer');
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok && after.value.facts.movements).toEqual(setup.paid.snapshot.facts.movements);
    await parent.locator('.manage-series-list').click();
    await expect(manager.locator('.series-catalogue')).toContainText('Previsões até 30/11/2026');
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10f: cadastra mensal, cancela sem gravar, paga uma ocorrência e preserva os outros meses', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page'),
      form = parent.locator('fd-commitment-form'),
      info = parent.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const before = await page.evaluate(() => window.finDesk!.storage.getDemo());
    await parent.getByRole('button', { name: 'Adicionar compromisso', exact: true }).click();
    await form.getByRole('button', { name: 'Mensal', exact: true }).click();
    await expect(form.locator('[name="dueOn"]')).toHaveAttribute('min', '2026-10-29');
    await form.locator('[name="name"]').fill('Mensal fictícia');
    await form.locator('[name="amount"]').fill('90,00');
    await form.locator('[name="dueOn"]').fill('2026-10-31');
    await form.locator('[name="destination"]').fill('Destino mensal fictício');
    await form.locator('[name="category"]').selectOption('casa');
    await expect(form.locator('.schedule-preview')).toContainText(
      '31/10/2026 · 30/11/2026 · 31/12/2026',
    );
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    await panel.screenshot({ path: 'test-results/f10f-monthly-wide.png' });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        form.evaluate((node) => {
          const content = node.getBoundingClientRect(),
            card = node.closest('.card-shell')!.getBoundingClientRect();
          return content.bottom <= card.bottom + 1 && content.right <= card.right + 1;
        }),
      )
      .toBe(true);
    await panel.screenshot({ path: 'test-results/f10f-monthly-narrow.png' });
    await form.locator('[name="name"]').focus();
    await page.keyboard.press('Escape');
    await expect(form).toHaveCount(0);
    await expect(
      parent.getByRole('button', { name: 'Adicionar compromisso', exact: true }),
    ).toBeFocused();
    expect(await page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual(before);
    await parent.getByRole('button', { name: 'Adicionar compromisso', exact: true }).click();
    await form.getByRole('button', { name: 'Mensal', exact: true }).click();
    await form.locator('[name="name"]').fill('Mensal fictícia');
    await form.locator('[name="amount"]').fill('90,00');
    await form.locator('[name="dueOn"]').fill('2026-10-31');
    await form.locator('[name="destination"]').fill('Destino mensal fictício');
    await form.locator('[name="category"]').selectOption('casa');
    await form.getByRole('button', { name: 'Salvar compromisso', exact: true }).click();
    await expect(form).toHaveCount(0);
    await expect(info).toContainText('Mensal fictícia');
    await expect(info).toContainText('Valor previsto pela recorrência');
    await expect(info.locator('.history-count')).toContainText('0 pagamentos');
    await expect(parent.locator('.interval-total')).toContainText('Inclui valores previstos');
    const created = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(created.ok && before.ok).toBe(true);
    if (!created.ok || !before.ok) throw new Error('Snapshot indisponível.');
    expect(created.value.facts.movements).toEqual(before.value.facts.movements);
    expect(created.value.facts.commitments).toEqual(before.value.facts.commitments);
    await info.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
    const payment = parent.locator('fd-commitment-payment-form');
    await expect(payment).toContainText('somente deste vencimento');
    await payment.getByRole('button', { name: 'Cancelar', exact: true }).click();
    expect(await page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual(created);
    await info.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
    await payment.getByRole('button', { name: 'Registrar saída', exact: true }).click();
    await payment.locator('[name="paidOn"]').fill('2026-10-29');
    await payment
      .getByRole('button', { name: 'Registrar saída e marcar pago', exact: true })
      .click();
    await expect(info.locator('.status')).toHaveText('Pago');
    await expect(info.locator('.history-count')).toContainText('1 pagamento');
    await info.getByRole('button', { name: 'Corrigir vínculo', exact: true }).click();
    const correction = parent.locator('fd-commitment-payment-correction-form');
    await correction.getByRole('button', { name: 'Remover vínculo', exact: true }).click();
    await correction.getByRole('button', { name: 'Confirmar remoção', exact: true }).click();
    await expect(info).toContainText('Valor previsto pela recorrência');
    await expect(info.locator('.history-count')).toContainText('0 pagamentos');
    const unlinked = await page.evaluate(() => window.finDesk!.storage.getDemo());
    if (!unlinked.ok) throw new Error(unlinked.error.message);
    expect(unlinked.value.facts.movements.length).toBe(before.value.facts.movements.length + 1);
    expect(unlinked.value.facts.commitments!.length).toBe(
      before.value.facts.commitments!.length + 1,
    );
    await page.getByRole('button', { name: 'Expandir seleção do mês', exact: true }).click();
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    await parent.locator('[data-calendar-date="2026-11-30"]').click();
    await expect(info).toContainText('Mensal fictícia');
    await expect(info).toContainText('Valor previsto pela recorrência');
    await expect(info.locator('.commitment-value')).toHaveText('R$ 90,00');
    expect(await page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual(unlinked);
    expect(errors).toEqual([]);
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    expect(await reopened.page.evaluate(() => window.finDesk!.storage.getDemo())).toEqual(unlinked);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10f: prévia anual bissexta, término inclusivo e consulta temporária sem gravar previsões', async () => {
  test.setTimeout(90_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page'),
      form = parent.locator('fd-commitment-form');
    await parent.getByRole('button', { name: 'Adicionar compromisso', exact: true }).click();
    await form.getByRole('button', { name: 'Anual', exact: true }).click();
    await form.locator('[name="name"]').fill('Anual bissexta fictícia');
    await form.locator('[name="amount"]').fill('1200,00');
    await form.locator('[name="dueOn"]').fill('2028-02-29');
    await form.locator('[name="until"]').fill('2032-02-29');
    await expect(form.locator('.schedule-preview')).toContainText(
      '29/02/2028 · 28/02/2029 · 28/02/2030',
    );
    await form.locator('[name="until"]').fill('2028-02-29');
    await expect(form.locator('.schedule-preview')).not.toContainText('28/02/2029');
    await form.locator('[name="until"]').fill('2032-02-29');
    await parent
      .locator('[data-card-id="commitment-agenda"]')
      .screenshot({ path: 'test-results/f10f-annual-wide.png' });
    await form.getByRole('button', { name: 'Salvar compromisso', exact: true }).click();
    await expect(parent.locator('.save-notice')).toContainText('fora da consulta atual');
    await parent.getByRole('button', { name: 'Ver compromisso', exact: true }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('fevereiro de 2028');
    const info = parent.locator('fd-commitment-detail');
    await expect(info).toContainText('Anual bissexta fictícia');
    await expect(info).toContainText('Anual');
    await expect(info).toContainText('Valor previsto pela recorrência');
    await expect(info.locator('.history-count')).toContainText('0 pagamentos');
    await expect(info.locator('.commitment-value')).toHaveText('R$ 1.200,00');
    await parent.screenshot({ path: 'test-results/f10f-annual-detail.png' });
    await parent.getByRole('button', { name: 'Voltar ao período', exact: true }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('outubro de 2026');
    const state = await page.evaluate(() => window.finDesk!.storage.getDemo());
    if (!state.ok) throw new Error(state.error.message);
    expect(state.value.facts.commitments?.some((item) => item.nature === 'planned')).toBe(false);
    expect(state.value.facts.commitmentSeries?.find((item) => item.schedule)?.schedule?.until).toBe(
      '2032-02-29',
    );
  } finally {
    await app?.close();
    await clean(profile);
  }
});
async function clean(profile: string) {
  if (
    dirname(resolve(profile)) !== resolve(tmpdir()) ||
    !basename(profile).startsWith('findesk-commitments-ui-')
  )
    throw new Error('Perfil inválido.');
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
async function launch(profile: string) {
  const env: Record<string, string> = { FINDESK_TEST_MODE: '1' };
  for (const [key, value] of Object.entries(process.env))
    if (value !== undefined && key !== 'ELECTRON_RUN_AS_NODE') env[key] = value;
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
  await page.getByRole('link', { name: 'Compromissos', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Período de compromissos' })).toBeVisible();
  return { app, page };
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

test('D182–D184: calendário maior à esquerda, detalhes grandes, histórico, pendências e contexto', async () => {
  test.setTimeout(90_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const calendar = page.locator('[data-card-id="commitment-calendar"]'),
      panel = page.locator('[data-card-id="commitment-agenda"]'),
      info = page.locator('fd-commitment-detail');
    const left = (await calendar.boundingBox())!,
      right = (await panel.boundingBox())!;
    expect(left.x).toBeLessThan(right.x);
    expect(left.width).toBeGreaterThan(right.width * 1.5);
    await expect(parent.getByRole('group', { name: 'Apresentação dos compromissos' })).toHaveCount(
      0,
    );
    const title = (await calendar.locator('h2').boundingBox())!,
      filters = (await calendar
        .getByRole('group', { name: 'Situação dos compromissos' })
        .boundingBox())!,
      restore = (await parent
        .getByRole('button', { name: 'Restaurar layout', exact: true })
        .boundingBox())!;
    expect(filters.x).toBeGreaterThan(title.x + title.width);
    expect(Math.abs(filters.y - title.y)).toBeLessThan(12);
    const tools = (await parent.locator('.commitment-tools').boundingBox())!;
    expect(Math.abs(restore.x + restore.width - tools.x - tools.width)).toBeLessThan(2);
    await expect.poll(async () => (await parent.boundingBox())!.height).toBeGreaterThan(600);
    await parent.screenshot({ path: 'test-results/f10a-d195-controls-wide.png' });
    await expect(info).toContainText('Selecione um dia');
    await expect(parent.locator('table, .commitment-row')).toHaveCount(0);
    const baseline = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      general: await window.finDesk!.storage.getCardLayout(),
      invoices: await window.finDesk!.storage.getInvoiceCardsLayout(),
      layout: await window.finDesk!.storage.getCommitmentCardsLayout(),
      period: document.querySelector('fd-period-control')?.textContent,
    }));
    const day = parent.locator('[data-calendar-date="2026-10-15"]');
    await expect(day.locator('.day-visual')).toHaveCount(1);
    await expect(day.locator('.day-visual')).toHaveAttribute('title', /Energia · Casa/);
    await day.focus();
    await page.keyboard.press('Enter');
    await expect(info.locator('.commitment-value')).toHaveText('R$ 120,00');
    await expect(info.locator('.primary-facts')).toHaveCount(0);
    await expect(info.locator('.category-cards .category-card')).toContainText('Casa');
    await expect(info.locator('.destination-facts')).toContainText('Mensal');
    await expect(info.locator('.commitment-heading header')).toHaveText('Pago');
    await expect(info.locator('.status')).toHaveClass(/paid/);
    await expect(info.locator('.commitment-heading header')).not.toContainText('Compromisso');
    await expect(info).toContainText('Energia — demonstração');
    await expect(info).toContainText('Casa');
    await expect(info).toContainText('Mensal');
    await expect(info.locator('.history-count')).toContainText('10 pagamentos');
    await expect(info.locator('.history-count')).toHaveAttribute(
      'aria-label',
      'Histórico conhecido: 10 pagamentos',
    );
    expect(
      await info
        .locator('.frequency-heading')
        .evaluate((heading) =>
          Math.abs(
            heading.getBoundingClientRect().top -
              heading.querySelector('.history-count')!.getBoundingClientRect().top,
          ),
        ),
    ).toBeLessThan(8);
    await expect(info.locator('.variation-section')).toContainText('+R$ 10,00');
    await expect(info.locator('.variation-section')).toContainText('+9,1%');
    expect(
      await info.locator('.variation-section > strong').evaluate((node) => {
        const label = node.querySelector('small');
        return label
          ? Math.abs(node.getBoundingClientRect().top - label.getBoundingClientRect().top)
          : 100;
      }),
    ).toBeLessThan(20);
    await expect(info.locator('.variation-section')).toContainText('R$ 110,00');
    await expect(
      info.getByRole('button', { name: 'Ver registro anterior de 15/07/2026' }),
    ).toHaveAttribute('title', '15/07/2026');
    await expect(info.locator('.value-comparison')).toContainText(/R\$ 110,00\s*→\s*R\$ 120,00/);
    await expect(info).not.toContainText('Pagamento identificado em');
    const currentTotal = await parent.locator('.interval-total').textContent();
    await info.getByRole('button', { name: 'Ver registro anterior de 15/07/2026' }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('julho de 2026');
    await expect(parent.locator('[data-calendar-date="2026-07-15"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(info.locator('.commitment-value')).toHaveText('R$ 110,00');
    await expect(info).toContainText('Registro histórico · 15/07/2026');
    await expect(info.locator('fd-commitment-history-chart .chart-summary strong')).toHaveText(
      'R$ 1.030,00',
    );
    expect(await parent.locator('.interval-total').textContent()).toBe(currentTotal);
    await parent.getByRole('button', { name: 'Voltar ao período' }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('outubro de 2026');
    await expect(info.locator('.commitment-value')).toHaveText('R$ 120,00');
    await expect
      .poll(() =>
        panel
          .locator('.card-content')
          .evaluate(
            (node) =>
              getComputedStyle(node).overflowY === 'visible' &&
              node.scrollHeight <= node.clientHeight + 1,
          ),
      )
      .toBe(true);
    await page.locator('.workspace').evaluate((node) => {
      node.scrollTop = 0;
    });
    await parent.screenshot({ path: 'test-results/f10a-detail-wide.png' });
    await choose(page, 'Moeda', 'USD');
    await expect(info.locator('.commitment-value')).toHaveText('US$ 24,00');
    await expect(info.locator('.variation-section')).toContainText('+US$ 2,00');
    await expect(info.locator('.value-comparison')).toContainText(/US\$ 22,00\s*→\s*US\$ 24,00/);
    await expect(info.locator('.history-count')).toContainText('10 pagamentos');
    await choose(page, 'Moeda', 'original');
    const pending = parent.locator('[data-pending-id="bill:commitment-previous-demo"]');
    await pending.click();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 75,00');
    await expect(info).toContainText('Não informado');
    await expect(info.locator('.status')).toHaveText('Vencido');
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('outubro de 2026');
    await expect(parent.getByRole('button', { name: 'Seguir Finanças' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(pending).toHaveAttribute('aria-pressed', 'true');
    await parent.locator('[data-calendar-date="2026-10-16"]').click();
    await expect(info).toContainText('Nenhum compromisso neste dia e filtro');
    await parent.getByRole('button', { name: 'Próximos 30 dias', exact: true }).click();
    await expect(parent.locator('.interval-total')).toContainText('R$ 1.373,14');
    await expect(parent.locator('.interval-total')).toContainText('2 valores parciais conhecidos');
    await expect(pending).toBeVisible();
    await parent.getByRole('button', { name: 'Próximo mês no calendário', exact: true }).click();
    await parent.locator('[data-calendar-date="2026-11-05"]').click();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 900,00');
    await expect(info.locator('h3')).toHaveText('Aluguel');
    const after = await page.evaluate(async () => ({
      demo: await window.finDesk!.storage.getDemo(),
      general: await window.finDesk!.storage.getCardLayout(),
      invoices: await window.finDesk!.storage.getInvoiceCardsLayout(),
      layout: await window.finDesk!.storage.getCommitmentCardsLayout(),
      period: document.querySelector('fd-period-control')?.textContent,
    }));
    expect(after).toEqual(baseline);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(900, 920));
    await expect.poll(async () => (await calendar.boundingBox())!.width).toBeGreaterThan(500);
    await expect
      .poll(async () => {
        const upper = (await calendar.boundingBox())!,
          lower = (await panel.boundingBox())!;
        return lower.y - upper.y - upper.height;
      })
      .toBeGreaterThanOrEqual(0);
    expect(await parent.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.locator('.workspace').evaluate((node) => {
      node.scrollTop = 0;
    });
    await page.screenshot({ path: 'test-results/f10a-d195-controls-narrow.png' });
    await panel.screenshot({ path: 'test-results/f10a-detail-narrow.png' });
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10b: cadastro avulso dentro/fora da consulta preserva saldo e permite ver o registro', async () => {
  test.setTimeout(90_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const current = await launch(profile);
    app = current.app;
    const page = current.page,
      parent = page.locator('fd-commitment-page');
    await parent.getByRole('button', { name: 'Adicionar compromisso' }).click();
    await expect(parent.locator('fd-commitment-form [name="name"]')).toBeFocused();
    const form = parent.locator('fd-commitment-form');
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    const originalLayout = await page.evaluate(async () =>
      window.finDesk!.storage.getCommitmentCardsLayout(),
    );
    const contained = () =>
      form.evaluate((node) => {
        const formBox = node.getBoundingClientRect();
        const cardBox = node.closest('[data-card-id]')!.getBoundingClientRect();
        return (
          formBox.left >= cardBox.left - 1 &&
          formBox.right <= cardBox.right + 1 &&
          formBox.bottom <= cardBox.bottom - 1
        );
      });
    await expect.poll(contained).toBe(true);
    expect(
      await page.evaluate(async () => window.finDesk!.storage.getCommitmentCardsLayout()),
    ).toEqual(originalLayout);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1200, 920));
    await expect.poll(contained).toBe(true);
    await panel.locator('.card-shell').focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await expect.poll(contained).toBe(true);
    await page.keyboard.press('Shift+ArrowRight');
    await expect.poll(contained).toBe(true);
    await panel.screenshot({ path: 'test-results/f10b-form-compact.png' });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(900, 920));
    await expect.poll(contained).toBe(true);
    await panel.locator('.card-shell').focus();
    await page.keyboard.press('Shift+ArrowUp');
    await expect.poll(contained).toBe(true);
    await page.keyboard.press('Shift+ArrowDown');
    await expect.poll(contained).toBe(true);
    await parent.screenshot({ path: 'test-results/f10b-form-narrow.png' });
    await form.locator('[name="name"]').focus();
    await page.keyboard.press('Escape');
    await expect(parent.locator('fd-commitment-form')).toHaveCount(0);
    await expect(parent.getByRole('button', { name: 'Adicionar compromisso' })).toBeFocused();
    const before = await page.evaluate(async () => window.finDesk!.storage.getDemo());
    const create = async (name: string, dueOn: string) => {
      await parent.getByRole('button', { name: 'Adicionar compromisso' }).click();
      const form = parent.locator('fd-commitment-form');
      await form.locator('[name="name"]').fill(name);
      await form.locator('[name="amount"]').fill('12,34');
      await form.locator('[name="dueOn"]').fill(dueOn);
      await form.locator('[name="destination"]').fill('Destino fictício');
      await form.locator('[name="category"]').selectOption('casa');
      if (name === 'Consulta outubro')
        await parent.screenshot({ path: 'test-results/f10b-form-wide.png' });
      await form.getByRole('button', { name: 'Salvar compromisso' }).click();
      await expect(form).toHaveCount(0);
    };
    await create('Consulta outubro', '2026-10-20');
    await expect(parent.locator('[data-calendar-date="2026-10-20"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(parent.locator('fd-commitment-detail')).toContainText('Destino fictício');
    await create('Consulta novembro', '2026-11-20');
    await expect(parent.locator('.save-notice')).toContainText('fora da consulta atual');
    await parent.getByRole('button', { name: 'Ver compromisso' }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('novembro de 2026');
    await expect(parent.locator('[data-calendar-date="2026-11-20"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(parent.locator('fd-commitment-detail')).toContainText('Consulta novembro');
    await parent.getByRole('button', { name: 'Voltar ao período' }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('outubro de 2026');
    const after = await page.evaluate(async () => window.finDesk!.storage.getDemo());
    expect(after.ok && before.ok).toBe(true);
    if (after.ok && before.ok) {
      expect(after.value.facts.movements).toEqual(before.value.facts.movements);
      expect(after.value.facts.commitments?.length).toBe(
        (before.value.facts.commitments?.length ?? 0) + 2,
      );
    }
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    const stored = await reopened.page.evaluate(async () => window.finDesk!.storage.getDemo());
    expect(
      stored.ok &&
        stored.value.facts.commitments?.some((item) => item.name === 'Consulta novembro'),
    ).toBe(true);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10c: edita avulso, cancela, preserva campos em falha e consulta externa sem alterar caixa', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page'),
      info = parent.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await parent.locator('[data-calendar-date="2026-10-15"]').click();
    await expect(info.getByRole('button', { name: 'Editar compromisso', exact: true })).toHaveCount(
      0,
    );
    await parent.getByRole('button', { name: 'Adicionar compromisso', exact: true }).click();
    const form = parent.locator('fd-commitment-form');
    await form.locator('[name="name"]').fill('Consulta editável');
    await form.locator('[name="amount"]').fill('150,00');
    await form.locator('[name="dueOn"]').fill('2026-10-22');
    await form.locator('[name="destination"]').fill('Destino inicial');
    await form.locator('[name="category"]').selectOption('casa');
    await form.getByRole('button', { name: 'Salvar compromisso' }).click();
    await expect(info).toContainText('Consulta editável');
    const before = await page.evaluate(() => window.finDesk!.storage.getDemo());
    await info.getByRole('button', { name: 'Editar compromisso', exact: true }).click();
    await expect(form.locator('h2')).toHaveText('Editar compromisso');
    await expect(form.locator('[name="name"]')).toBeFocused();
    await expect(form.locator('[name="amount"]')).toHaveValue('150,00');
    await expect(form.locator('[name="category"]')).toHaveValue('casa');
    expect(await form.locator('[name="account"] option').allTextContents()).not.toContainEqual(
      expect.stringContaining('USD'),
    );
    await form.locator('[name="amount"]').fill('999,00');
    await page.keyboard.press('Escape');
    await expect(form).toHaveCount(0);
    await expect(
      info.getByRole('button', { name: 'Editar compromisso', exact: true }),
    ).toBeFocused();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 150,00');
    await info.getByRole('button', { name: 'Editar compromisso', exact: true }).click();
    await form.locator('[name="amount"]').fill('180,00');
    await form.locator('[name="dueOn"]').fill('2026-10-23');
    await form.locator('[name="destination"]').fill('Destino corrigido');
    const db = new DatabaseSync(join(profile, 'storage', 'demo.sqlite'));
    try {
      db.exec(
        "CREATE TRIGGER fail_commitment_ui BEFORE UPDATE ON demo_state BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
      );
      await form.getByRole('button', { name: 'Salvar compromisso' }).click();
      await expect(form.getByRole('alert')).toBeVisible();
      await expect(form.locator('[name="amount"]')).toHaveValue('180,00');
      db.exec('DROP TRIGGER fail_commitment_ui');
    } finally {
      db.close();
    }
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    await panel.screenshot({ path: 'test-results/f10c-edit-wide.png' });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        form.evaluate((element) => {
          const form = element.getBoundingClientRect(),
            card = element.closest('.card-shell')!.getBoundingClientRect();
          return form.bottom <= card.bottom + 1 && form.right <= card.right + 1;
        }),
      )
      .toBe(true);
    await panel.screenshot({ path: 'test-results/f10c-edit-narrow.png' });
    await form.getByRole('button', { name: 'Salvar compromisso' }).click();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 180,00');
    await expect(info).toContainText('Destino corrigido');
    await expect(parent.locator('[data-calendar-date="2026-10-23"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await info.getByRole('button', { name: 'Editar compromisso', exact: true }).click();
    const concurrent = await page.evaluate(async () => {
      const snapshot = await window.finDesk!.storage.getDemo();
      if (!snapshot.ok) throw new Error(snapshot.error.message);
      const item = snapshot.value.facts.commitments!.find(
        (row) => row.name === 'Consulta editável',
      )!;
      const draft = await window.finDesk!.storage.getCommitmentEdit(item.id);
      if (!draft.ok) throw new Error(draft.error.message);
      return window.finDesk!.storage.editCommitment({
        requestId: crypto.randomUUID(),
        commitmentId: item.id,
        expectedToken: draft.value.token,
        accountId: item.accountId,
        name: item.name,
        dueOn: item.dueOn,
        amountMinor: 18100,
        destination: item.destination ?? null,
        categoryId: item.categoryId ?? null,
      });
    });
    expect(concurrent.ok).toBe(true);
    await form.locator('[name="amount"]').fill('185,00');
    await form.getByRole('button', { name: 'Salvar compromisso' }).click();
    await expect(form.getByRole('alert')).toContainText('mudou desde');
    await expect(form.locator('[name="amount"]')).toHaveValue('185,00');
    await form.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await info.getByRole('button', { name: 'Editar compromisso', exact: true }).click();
    await expect(form.locator('[name="amount"]')).toHaveValue('181,00');
    await form.locator('[name="amount"]').fill('180,00');
    await form.locator('[name="dueOn"]').fill('2026-12-04');
    await form.locator('[name="category"]').selectOption('');
    await form.getByRole('button', { name: 'Salvar compromisso' }).click();
    await expect(parent.locator('.save-notice')).toContainText('fora da consulta atual');
    await parent.getByRole('button', { name: 'Ver compromisso', exact: true }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('dezembro de 2026');
    await expect(info).toContainText('Sem categoria');
    await info.getByRole('button', { name: 'Editar compromisso', exact: true }).click();
    await form.locator('[name="name"]').fill('Descartar correção');
    await form.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(info).toContainText('Consulta editável');
    await parent.getByRole('button', { name: 'Voltar ao período', exact: true }).click();
    await expect(parent.locator('.calendar-navigation h3')).toHaveText('outubro de 2026');
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok && before.ok).toBe(true);
    if (before.ok && after.ok) {
      expect(after.value.facts.movements).toEqual(before.value.facts.movements);
      expect(after.value.facts.commitments?.length).toBe(before.value.facts.commitments?.length);
      const original = before.value.facts.commitments!.find(
        (item) => item.name === 'Consulta editável',
      )!;
      const edited = after.value.facts.commitments!.find((item) => item.id === original.id)!;
      expect(edited.origin).toEqual(original.origin);
      expect(edited.amount?.minorUnits).toBe(18000);
      expect(edited.dueOn).toBe('2026-12-04');
    }
    expect(errors).toEqual([]);
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    const stored = await reopened.page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(
      stored.ok &&
        stored.value.facts.commitments?.some(
          (item) => item.name === 'Consulta editável' && item.dueOn === '2026-12-04',
        ),
    ).toBe(true);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10d: registra saída uma vez, conserva campos em falha, adapta card e revela pago fora do filtro', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page'),
      info = parent.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const made = await page.evaluate(async () => {
      const result = await window.finDesk!.storage.createCommitment({
        requestId: crypto.randomUUID(),
        accountId: 'demo-a',
        name: 'Consulta para pagamento',
        amountMinor: 15000,
        dueOn: '2026-10-20' as CivilDate,
        categoryId: 'casa',
        destination: 'Destino fictício',
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    });
    await page.reload();
    await expect(parent.getByRole('group', { name: 'Período de compromissos' })).toBeVisible();
    await parent.getByRole('button', { name: 'Vencidos', exact: true }).click();
    await parent.locator('[data-calendar-date="2026-10-20"]').click();
    await info.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
    const form = parent.locator('fd-commitment-payment-form');
    await expect(form.getByRole('button', { name: 'Vincular despesa', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(form).toHaveCount(0);
    await expect(
      info.getByRole('button', { name: 'Registrar pagamento', exact: true }),
    ).toBeFocused();
    await info.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
    await form.getByRole('button', { name: 'Registrar saída', exact: true }).click();
    await expect(form.locator('.payment-summary strong')).toHaveText('R$ 150,00');
    await form.locator('[name="paidOn"]').fill('2026-10-22');
    await form.locator('[name="paymentCategory"]').selectOption('casa');
    const db = new DatabaseSync(join(profile, 'storage', 'demo.sqlite'));
    try {
      db.exec(
        "CREATE TRIGGER fail_payment_ui BEFORE INSERT ON commitment_payments BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
      );
      await form
        .getByRole('button', { name: 'Registrar saída e marcar pago', exact: true })
        .click();
      await expect(form.getByRole('alert')).toBeVisible();
      await expect(form.locator('[name="paidOn"]')).toHaveValue('2026-10-22');
      db.exec('DROP TRIGGER fail_payment_ui');
    } finally {
      db.close();
    }
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    await panel.screenshot({ path: 'test-results/f10d-payment-wide.png' });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        form.evaluate((element) => {
          const form = element.getBoundingClientRect(),
            card = element.closest('.card-shell')!.getBoundingClientRect();
          return form.bottom <= card.bottom + 1 && form.right <= card.right + 1;
        }),
      )
      .toBe(true);
    await panel.screenshot({ path: 'test-results/f10d-payment-narrow.png' });
    await form.getByRole('button', { name: 'Registrar saída e marcar pago', exact: true }).click();
    await expect(form).toHaveCount(0);
    await expect(parent.locator('.save-notice')).toContainText(
      'Pagamento registrado. Compromisso fora da consulta atual.',
    );
    await expect(parent.getByRole('button', { name: 'Vencidos', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await parent.getByRole('button', { name: 'Ver compromisso', exact: true }).click();
    await expect(info.locator('.status')).toHaveText('Pago');
    await expect(info.locator('.payment-date')).toHaveText('Pago em 22/10/2026');
    await expect(info.locator('.history-count')).toHaveText('1 pagamento');
    await expect(
      info.getByRole('button', { name: 'Registrar pagamento', exact: true }),
    ).toHaveCount(0);
    await expect(info.getByRole('button', { name: 'Editar compromisso', exact: true })).toHaveCount(
      0,
    );
    await expect(parent.locator('[data-calendar-date="2026-10-20"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await panel.screenshot({ path: 'test-results/f10d-paid-detail.png' });
    await parent.getByRole('button', { name: 'Voltar ao período', exact: true }).click();
    await expect(parent.getByRole('button', { name: 'Vencidos', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok).toBe(true);
    if (after.ok) {
      const item = after.value.facts.commitments!.find((row) => row.id === made.commitmentId)!;
      expect(item.dueOn).toBe('2026-10-20');
      expect(after.value.facts.movements.length).toBe(made.snapshot.facts.movements.length + 1);
      const movement = after.value.facts.movements.find(
        (row) => row.id === item.paymentMovementId,
      )!;
      expect(movement.delta.minorUnits).toBe(-15000);
      expect(movement.on).toBe('2026-10-22');
    }
    expect(errors).toEqual([]);
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    await reopened.page.locator('[data-calendar-date="2026-10-20"]').click();
    await expect(reopened.page.locator('fd-commitment-detail .payment-date')).toHaveText(
      'Pago em 22/10/2026',
    );
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10d: escolhe despesa explicitamente, recusa conflito, remove pendência e protege pagamento no extrato', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page'),
      info = parent.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const setup = await page.evaluate(async () => {
      const expense = await window.finDesk!.storage.createExpense({
        requestId: crypto.randomUUID(),
        accountId: 'demo-a',
        amountMinor: 15000,
        on: '2026-10-22' as CivilDate,
        description: 'Registro com nome diferente',
        merchant: { mode: 'none' },
        classification: { mode: 'manual', categoryId: 'casa' },
      });
      if (!expense.ok) throw new Error(expense.error.message);
      const bill = await window.finDesk!.storage.createCommitment({
        requestId: crypto.randomUUID(),
        accountId: 'demo-a',
        name: 'Pendência para vincular',
        amountMinor: 15000,
        dueOn: '2026-09-20' as CivilDate,
        categoryId: 'casa',
        destination: null,
      });
      if (!bill.ok) throw new Error(bill.error.message);
      return { expense: expense.value, bill: bill.value };
    });
    await page.reload();
    await parent.locator(`[data-pending-id="bill:${setup.bill.commitmentId}"]`).click();
    await info.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
    const form = parent.locator('fd-commitment-payment-form');
    await expect(
      form.getByRole('button', { name: 'Vincular e marcar pago', exact: true }),
    ).toBeDisabled();
    await form.getByRole('radio', { name: /Registro com nome diferente/ }).check();
    await parent
      .locator('[data-card-id="commitment-agenda"]')
      .screenshot({ path: 'test-results/f10d-link-existing.png' });
    const classified = await page.evaluate(
      (movementId) => window.finDesk!.storage.classifyMovement({ movementId, categoryId: null }),
      setup.expense.movementId,
    );
    expect(classified.ok).toBe(true);
    await form.getByRole('button', { name: 'Vincular e marcar pago', exact: true }).click();
    await expect(form.getByRole('alert')).toContainText('mudou');
    await expect(form.getByRole('radio', { name: /Registro com nome diferente/ })).toBeChecked();
    await form.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await info.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
    await form.getByRole('radio', { name: /Registro com nome diferente/ }).check();
    await form.getByRole('button', { name: 'Vincular e marcar pago', exact: true }).click();
    await expect(parent.locator(`[data-pending-id="bill:${setup.bill.commitmentId}"]`)).toHaveCount(
      0,
    );
    await parent.getByRole('button', { name: 'Ver compromisso', exact: true }).click();
    await expect(info.locator('.status')).toHaveText('Pago');
    await expect(info.locator('.payment-date')).toHaveText('Pago em 22/10/2026');
    await expect(info).toContainText('Sem categoria');
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok && JSON.stringify(after.value.facts.movements)).toBe(
      JSON.stringify(setup.bill.snapshot.facts.movements),
    );
    await page.getByRole('link', { name: 'Movimentações', exact: true }).click();
    const row = page.locator(`[data-movement-id="${setup.expense.movementId}"]`).first();
    await expect(row.getByRole('button', { name: 'Excluir despesa', exact: true })).toBeDisabled();
    await row.getByRole('button', { name: 'Editar despesa', exact: true }).click();
    const expensePanel = page.locator('fd-expense-panel');
    await expect(expensePanel.locator('#expense-value')).toHaveAttribute('readonly', '');
    await expect(expensePanel).toContainText('Pagamento vinculado a compromisso');
    const accounts = expensePanel.locator('.account-choices button');
    for (let index = 0; index < (await accounts.count()); index++)
      await expect(accounts.nth(index)).toBeDisabled();
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

async function correctionScenario(page: Page) {
  const setup = await page.evaluate(async () => {
    const make = async (description: string, on: CivilDate, categoryId: string | null) => {
      const result = await window.finDesk!.storage.createExpense({
        requestId: crypto.randomUUID(),
        accountId: 'demo-a',
        amountMinor: 15000,
        on,
        description,
        merchant: { mode: 'none' },
        classification: { mode: 'manual', categoryId },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    };
    const a = await make('Saída original', '2026-10-21' as CivilDate, 'casa'),
      b = await make('Outra saída compatível', '2026-10-23' as CivilDate, null);
    const bill = await window.finDesk!.storage.createCommitment({
      requestId: crypto.randomUUID(),
      accountId: 'demo-a',
      name: 'Correção fictícia',
      amountMinor: 15000,
      dueOn: '2026-10-20' as CivilDate,
      categoryId: 'casa',
      destination: null,
    });
    if (!bill.ok) throw new Error(bill.error.message);
    const draft = await window.finDesk!.storage.getCommitmentPayment(bill.value.commitmentId);
    if (!draft.ok) throw new Error(draft.error.message);
    const registration = {
      requestId: crypto.randomUUID(),
      commitmentId: bill.value.commitmentId,
      expectedToken: draft.value.token,
      payment: { mode: 'existing' as const, movementId: a.movementId },
    };
    const paid = await window.finDesk!.storage.registerCommitmentPayment(registration);
    if (!paid.ok) throw new Error(paid.error.message);
    return { a, b, registration, before: paid.value.snapshot };
  });
  await page.reload();
  await page.locator('fd-commitment-page [data-calendar-date="2026-10-20"]').click();
  return setup;
}

test('F10e: troca direta preserva caixa, erro mantém escolha, card adapta e vínculo reabre corrigido', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page'),
      info = parent.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const setup = await correctionScenario(page);
    await info.getByRole('button', { name: 'Corrigir vínculo', exact: true }).click();
    const form = parent.locator('fd-commitment-payment-correction-form');
    await expect(form.locator('h2')).toBeFocused();
    await expect(form.locator('.current-payment')).toContainText('Saída original');
    await expect(form.getByRole('button', { name: 'Salvar troca', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(info.getByRole('button', { name: 'Corrigir vínculo', exact: true })).toBeFocused();
    await info.getByRole('button', { name: 'Corrigir vínculo', exact: true }).click();
    await form.getByRole('radio', { name: /Outra saída compatível/ }).check();
    const panel = parent.locator('[data-card-id="commitment-agenda"]');
    await panel.screenshot({ path: 'test-results/f10e-correction-wide.png' });
    const db = new DatabaseSync(join(profile, 'storage', 'demo.sqlite'));
    try {
      db.exec(
        "CREATE TRIGGER fail_correction_ui BEFORE INSERT ON commitment_payment_changes BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
      );
      await form.getByRole('button', { name: 'Salvar troca', exact: true }).click();
      await expect(form.getByRole('alert')).toBeVisible();
      await expect(form.getByRole('radio', { name: /Outra saída compatível/ })).toBeChecked();
      db.exec('DROP TRIGGER fail_correction_ui');
    } finally {
      db.close();
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(950, 950));
    await expect
      .poll(() =>
        form.evaluate((element) => {
          const form = element.getBoundingClientRect(),
            card = element.closest('.card-shell')!.getBoundingClientRect();
          return form.bottom <= card.bottom + 1 && form.right <= card.right + 1;
        }),
      )
      .toBe(true);
    await panel.screenshot({ path: 'test-results/f10e-correction-narrow.png' });
    await form.getByRole('button', { name: 'Salvar troca', exact: true }).click();
    await expect(info.locator('.status')).toHaveText('Pago');
    await expect(info.locator('.payment-date')).toHaveText('Pago em 23/10/2026');
    await expect(info).toContainText('Sem categoria');
    const replay = await page.evaluate(
      (input) => window.finDesk!.storage.registerCommitmentPayment(input),
      setup.registration,
    );
    expect(
      replay.ok && replay.value.replayed && replay.value.movementId === setup.b.movementId,
    ).toBe(true);
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok && JSON.stringify(after.value.facts.movements)).toBe(
      JSON.stringify(setup.before.facts.movements),
    );
    expect(errors).toEqual([]);
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    await reopened.page.locator('[data-calendar-date="2026-10-20"]').click();
    await expect(reopened.page.locator('fd-commitment-detail .payment-date')).toHaveText(
      'Pago em 23/10/2026',
    );
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('F10e: confirmação cancela sem gravar, remoção conserva filtro e libera despesa no extrato', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const initial = await launch(profile);
    app = initial.app;
    const page = initial.page,
      parent = page.locator('fd-commitment-page'),
      info = parent.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const setup = await correctionScenario(page);
    await parent.getByRole('button', { name: 'Pagos', exact: true }).click();
    await info.getByRole('button', { name: 'Corrigir vínculo', exact: true }).click();
    const form = parent.locator('fd-commitment-payment-correction-form');
    await form.getByRole('button', { name: 'Remover vínculo', exact: true }).click();
    await expect(form.getByRole('group', { name: 'Confirmar remoção do vínculo' })).toContainText(
      'A despesa permanece no extrato',
    );
    await page.keyboard.press('Escape');
    await expect(info.locator('.status')).toHaveText('Pago');
    await info.getByRole('button', { name: 'Corrigir vínculo', exact: true }).click();
    await form.getByRole('button', { name: 'Remover vínculo', exact: true }).click();
    await parent
      .locator('[data-card-id="commitment-agenda"]')
      .screenshot({ path: 'test-results/f10e-unlink-confirmation.png' });
    await form.getByRole('button', { name: 'Confirmar remoção', exact: true }).click();
    await expect(parent.locator('.save-notice')).toContainText(
      'Vínculo removido. A despesa foi preservada.',
    );
    await expect(parent.getByRole('button', { name: 'Pagos', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await parent.getByRole('button', { name: 'Ver compromisso', exact: true }).click();
    await expect(info.locator('.status')).toHaveText('Vencido');
    await expect(info.locator('.payment-date')).toHaveCount(0);
    await expect(
      info.getByRole('button', { name: 'Registrar pagamento', exact: true }),
    ).toBeVisible();
    const replay = await page.evaluate(
      (input) => window.finDesk!.storage.registerCommitmentPayment(input),
      setup.registration,
    );
    expect(replay.ok && replay.value.replayed && replay.value.movementId === null).toBe(true);
    const after = await page.evaluate(() => window.finDesk!.storage.getDemo());
    expect(after.ok && JSON.stringify(after.value.facts.movements)).toBe(
      JSON.stringify(setup.before.facts.movements),
    );
    await parent.getByRole('button', { name: 'Voltar ao período', exact: true }).click();
    await expect(parent.getByRole('button', { name: 'Pagos', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('link', { name: 'Movimentações', exact: true }).click();
    const row = page.locator(`[data-movement-id="${setup.a.movementId}"]`).first();
    await expect(row.getByRole('button', { name: 'Excluir despesa', exact: true })).toBeEnabled();
    await row.getByRole('button', { name: 'Editar despesa', exact: true }).click();
    await expect(page.locator('fd-expense-panel #expense-value')).not.toHaveAttribute(
      'readonly',
      '',
    );
    expect(errors).toEqual([]);
  } finally {
    await app?.close();
    await clean(profile);
  }
});

test('D183: um compromisso por vez, setas/teclado, reorganização, persistência e erro recuperável', async () => {
  test.setTimeout(120_000);
  const profile = await mkdtemp(join(tmpdir(), 'findesk-commitments-ui-'));
  let app: ElectronApplication | undefined;
  try {
    const first = await launch(profile);
    const legacy = await first.page.evaluate(() =>
      window.finDesk!.storage.saveCommitmentPreferences({
        version: 1,
        period: 'finance',
        view: 'calendar',
      }),
    );
    expect(legacy.ok).toBe(true);
    await first.app.close();
    const demo = new DatabaseSync(join(profile, 'storage', 'demo.sqlite'));
    try {
      const data = JSON.parse(
        demo.prepare('SELECT payload FROM demo_state').get()!['payload'] as string,
      );
      data.facts.commitments.find(
        (row: { id: string }) => row.id === 'commitment-one-off-demo',
      ).dueOn = '2026-11-05';
      demo.prepare('UPDATE demo_state SET payload=?').run(JSON.stringify(data));
    } finally {
      demo.close();
    }
    const current = await launch(profile);
    app = current.app;
    const page = current.page,
      parent = page.locator('fd-commitment-page'),
      info = page.locator('fd-commitment-detail');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await expect(parent.locator('[data-card-id="commitment-calendar"]')).toBeVisible();
    await expect(parent.locator('[data-card-id="commitment-agenda"]')).toBeVisible();
    expect(
      await page.evaluate(() => window.finDesk!.storage.getCommitmentPreferences()),
    ).toMatchObject({ ok: true, value: { view: 'calendar', period: 'finance' } });
    await parent.getByRole('button', { name: 'Próximos 30 dias', exact: true }).click();
    await parent.getByRole('button', { name: 'Próximo mês no calendário', exact: true }).click();
    await parent.locator('[data-calendar-date="2026-11-05"]').click();
    await expect(parent.locator('.selection-navigation')).toContainText('1 de 2');
    await expect(info).toHaveCount(1);
    await expect(info.locator('.commitment-value')).toHaveText('R$ 150,00');
    await parent.getByRole('button', { name: 'Próximo compromisso', exact: true }).click();
    await expect(parent.locator('.selection-navigation')).toContainText('2 de 2');
    await expect(info.locator('.commitment-value')).toHaveText('R$ 900,00');
    await parent.getByRole('button', { name: 'Compromisso anterior', exact: true }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(info.locator('.commitment-value')).toHaveText('R$ 150,00');
    await page.keyboard.press('Escape');
    await expect(parent.locator('[data-calendar-date="2026-11-05"]')).toBeFocused();
    await expect(info).toContainText('Selecione um dia');
    const calendar = page.locator('[data-card-id="commitment-calendar"]'),
      detail = page.locator('[data-card-id="commitment-agenda"]');
    const same = await info.elementHandle(),
      source = (await calendar.boundingBox())!,
      target = (await detail.boundingBox())!;
    await page.mouse.move(source.x + 30, source.y + 25);
    await page.mouse.down();
    await page.mouse.move(target.x + 80, target.y + 35, { steps: 12 });
    await page.mouse.up();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const result = await window.finDesk!.storage.getCommitmentCardsLayout();
          return result.ok ? result.value?.cards.map((card) => card.id) : null;
        }),
      )
      .toEqual(['commitment-agenda', 'commitment-calendar']);
    expect(
      await same!.evaluate((node) => node === document.querySelector('fd-commitment-detail')),
    ).toBe(true);
    await detail.locator('.card-shell').focus();
    await page.keyboard.press('Shift+ArrowDown');
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const result = await window.finDesk!.storage.getCommitmentCardsLayout();
          return result.ok
            ? result.value?.cards.find((card) => card.id === 'commitment-agenda')?.rows
            : 0;
        }),
      )
      .toBeGreaterThan(7.5);
    const layoutBeforeFocus = await page.evaluate(() =>
      window.finDesk!.storage.getCommitmentCardsLayout(),
    );
    await parent.getByRole('button', { name: 'Expandir calendário', exact: true }).click();
    await expect(detail).toBeHidden();
    await expect(
      parent.getByRole('button', { name: 'Recolher calendário', exact: true }),
    ).toBeVisible();
    await parent.locator('[data-calendar-date="2026-11-05"]').click();
    await expect(detail).toBeVisible();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 150,00');
    await parent.getByRole('button', { name: 'Expandir detalhes', exact: true }).click();
    await expect(calendar).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(calendar).toBeVisible();
    await expect(info.locator('.commitment-value')).toHaveText('R$ 150,00');
    await parent.getByRole('button', { name: 'Expandir detalhes', exact: true }).click();
    await parent.getByRole('button', { name: 'Recolher detalhes', exact: true }).click();
    await expect(calendar).toBeVisible();
    expect(await page.evaluate(() => window.finDesk!.storage.getCommitmentCardsLayout())).toEqual(
      layoutBeforeFocus,
    );
    const db = new DatabaseSync(join(profile, 'storage', 'preferences.sqlite'));
    try {
      await expect
        .poll(() => page.evaluate(async () => window.finDesk!.storage.getCommitmentPreferences()))
        .toMatchObject({ ok: true, value: { view: 'split' } });
      db.exec(
        "CREATE TRIGGER fail_details_preferences BEFORE UPDATE ON preferences WHEN NEW.key='commitments.v1' BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
      );
      await parent.getByRole('button', { name: 'Seguir Finanças', exact: true }).click();
      await expect(parent.getByRole('alert')).toContainText('escolha vale apenas nesta execução');
      db.exec('DROP TRIGGER fail_details_preferences');
      await parent.getByRole('button', { name: 'Tentar salvar novamente', exact: true }).click();
      await expect(parent.getByRole('alert')).toHaveCount(0);
      await expect
        .poll(() => page.evaluate(async () => window.finDesk!.storage.getCommitmentPreferences()))
        .toMatchObject({ ok: true, value: { view: 'split', period: 'finance' } });
    } finally {
      db.close();
    }
    expect(errors).toEqual([]);
    await app.close();
    app = undefined;
    const reopened = await launch(profile);
    app = reopened.app;
    await expect(reopened.page.locator('[data-card-id="commitment-calendar"]')).toBeVisible();
    await expect(reopened.page.locator('fd-commitment-detail')).toContainText('Selecione um dia');
  } finally {
    await app?.close();
    await clean(profile);
  }
});
