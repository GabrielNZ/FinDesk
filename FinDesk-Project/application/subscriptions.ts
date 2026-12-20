import { validateFacts } from '../domain/finance';
import type { CivilDate } from '../domain/civil-date';
import type { SubscriptionFact } from '../domain/finance-facts';
import { money, addMoney, type Money, type ExchangeRate, type Currency } from '../domain/money';
import type { DemoSnapshot, FinancePreferences } from '../shared/storage-api';
import type { SubscriptionCatalogue } from '../shared/subscriptions';
import { ALL_ACCOUNTS } from './finance-context';
import { presentCardMoney } from './card-invoices';

export function parseSubscriptionCatalogue(
  value: unknown,
  snapshot: DemoSnapshot,
): SubscriptionCatalogue {
  validateFacts(snapshot.facts);
  const object = (input: unknown, keys: string) => {
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).sort().join(',') !== keys
    )
      throw new Error('Catálogo de assinaturas inválido.');
    return input as Record<string, unknown>;
  };
  const text = (input: unknown, max = 160) => {
    if (
      typeof input !== 'string' ||
      !input.trim() ||
      input !== input.trim() ||
      input.length > max ||
      Array.from(input).some(
        (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      )
    )
      throw new Error('Identificação inválida.');
    return input;
  };
  const data = object(value, 'services,version');
  if (data['version'] !== 1 || !Array.isArray(data['services']) || data['services'].length > 1000)
    throw new Error('Versão de assinaturas incompatível.');
  const seen = new Set<string>();
  const services = data['services'].map((input) => {
    const hasImage = input !== null && typeof input === 'object' && 'image' in input;
    const hasRevision = input !== null && typeof input === 'object' && 'revision' in input;
    const profile = object(
      input,
      `id,${hasImage ? 'image,' : ''}name,origin,payment,${hasRevision ? 'revision,' : ''}status`,
    );
    const revision = profile['revision'];
    if (
      hasRevision &&
      (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)
    )
      throw new Error('Revisão inválida.');
    if (hasImage && profile['image'] !== 'local') throw new Error('Imagem inválida.');
    const id = text(profile['id']);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(id) || seen.has(id))
      throw new Error('Assinatura repetida ou inválida.');
    seen.add(id);
    const fact = snapshot.facts.subscriptions.find((item) => item.id === id);
    const payment = object(profile['payment'], 'id,kind');
    if (
      !fact ||
      !['active', 'inactive'].includes(profile['status'] as string) ||
      !['account', 'card'].includes(payment['kind'] as string)
    )
      throw new Error('Assinatura sem vínculo válido.');
    const paymentId = text(payment['id']);
    const card =
      payment['kind'] === 'card'
        ? snapshot.facts.cards.find((item) => item.id === paymentId)
        : null;
    const account = snapshot.facts.accounts.find(
      (item) => item.id === (card?.accountId ?? (payment['kind'] === 'account' ? paymentId : null)),
    );
    if (!account || account.openingBalance.currency !== fact.billingAmount.currency)
      throw new Error('Conta ou moeda incompatível.');
    const origin = object(profile['origin'], 'externalId,kind,sourceId');
    if (!['manual', 'file', 'integration'].includes(origin['kind'] as string))
      throw new Error('Origem inválida.');
    return {
      id,
      name: text(profile['name'], 100),
      status: profile['status'] as 'active' | 'inactive',
      payment: { kind: payment['kind'] as 'account' | 'card', id: paymentId },
      origin: {
        kind: origin['kind'] as 'manual' | 'file' | 'integration',
        sourceId: text(origin['sourceId']),
        externalId: origin['externalId'] === null ? null : text(origin['externalId']),
      },
      ...(hasRevision ? { revision: revision as number } : {}),
      ...(hasImage ? { image: 'local' as const } : {}),
    };
  });
  return { version: 1, services };
}

export function subscriptionRows(
  snapshot: DemoSnapshot,
  catalogue: SubscriptionCatalogue,
  accountId: string,
  mode: FinancePreferences['currencyMode'],
  rate: ExchangeRate | null,
) {
  const checked = parseSubscriptionCatalogue(catalogue, snapshot);
  return checked.services.flatMap((profile) => {
    const fact = snapshot.facts.subscriptions.find((item) => item.id === profile.id)!;
    const card =
      profile.payment.kind === 'card'
        ? snapshot.facts.cards.find((item) => item.id === profile.payment.id)!
        : null;
    const account = snapshot.facts.accounts.find(
      (item) => item.id === (card?.accountId ?? profile.payment.id),
    )!;
    if (accountId !== ALL_ACCOUNTS && account.id !== accountId) return [];
    const history = [
      ...snapshot.facts.movements.flatMap((item) =>
        item.kind === 'expense' && item.subscriptionId === fact.id && item.on <= snapshot.asOf
          ? [
              {
                id: item.id,
                on: item.on,
                original: money(-item.delta.minorUnits, item.delta.currency),
                source: 'Conta',
                invoiceDueOn: null as CivilDate | null,
              },
            ]
          : [],
      ),
      ...snapshot.facts.purchases
        .filter((item) => item.subscriptionId === fact.id && item.purchasedOn <= snapshot.asOf)
        .map((item) => {
          const due = snapshot.facts.invoiceItems
            .filter((row) => row.purchaseId === item.id)
            .map(
              (row) =>
                snapshot.facts.invoices.find((invoice) => invoice.id === row.invoiceId)!.dueOn,
            )
            .sort();
          return {
            id: item.id,
            on: item.purchasedOn,
            original: item.total,
            source: 'Cartão',
            invoiceDueOn: due[0] ?? null,
          };
        }),
    ]
      .sort((a, b) => b.on.localeCompare(a.on) || a.id.localeCompare(b.id))
      .map((item) => ({
        ...item,
        amount: presentCardMoney(item.original, mode, snapshot.asOf, rate),
      }));
    return [
      {
        profile,
        fact,
        card,
        account,
        history,
        amount: presentCardMoney(fact.billingAmount, mode, snapshot.asOf, rate),
        equivalent: equivalentAmounts([fact], snapshot, mode, rate).values[0] ?? null,
      },
    ];
  });
}
export type SubscriptionRow = ReturnType<typeof subscriptionRows>[number];

/** Todo histórico vinculado, inclusive compras em fatura ainda não paga. */
export function subscriptionChargeTotals(
  rows: readonly SubscriptionRow[],
  snapshot: DemoSnapshot,
  mode: FinancePreferences['currencyMode'],
  rate: ExchangeRate | null,
) {
  const originals = new Map<Currency, Money>(),
    values = new Map<Currency, Money>();
  const count = rows.reduce((sum, row) => sum + row.history.length, 0);
  try {
    for (const row of rows)
      for (const charge of row.history) {
        const amount = charge.original;
        originals.set(
          amount.currency,
          addMoney(originals.get(amount.currency) ?? money(0, amount.currency), amount),
        );
      }
    for (const amount of originals.values()) {
      const shown = presentCardMoney(amount, mode, snapshot.asOf, rate);
      if (!shown) return { values: [], count, unavailable: true };
      values.set(
        shown.currency,
        addMoney(values.get(shown.currency) ?? money(0, shown.currency), shown),
      );
    }
    return { values: [...values.values()], count, unavailable: false };
  } catch {
    return { values: [], count, unavailable: true };
  }
}

/** Soma em duodécimos originais; arredonda o equivalente agregado uma vez. */
function equivalentAmounts(
  facts: readonly SubscriptionFact[],
  snapshot: DemoSnapshot,
  mode: FinancePreferences['currencyMode'],
  rate: ExchangeRate | null,
) {
  const sums = new Map<Currency, bigint>();
  for (const fact of facts)
    sums.set(
      fact.billingAmount.currency,
      (sums.get(fact.billingAmount.currency) ?? 0n) +
        BigInt(fact.billingAmount.minorUnits) * (fact.periodicity === 'annual' ? 1n : 12n),
    );
  const values: Money[] = [];
  let unavailable = false;
  // A conversão também ocorre antes do arredondamento final do equivalente.
  const targets = new Map<Currency, { numerator: bigint; denominator: bigint }>();
  for (const [currency, twelfths] of sums) {
    let target = currency,
      numerator = twelfths,
      denominator = 12n;
    if (mode !== 'original' && mode !== currency) {
      if (
        !rate ||
        rate.on > snapshot.asOf ||
        !presentCardMoney(money(0, currency), mode, snapshot.asOf, rate)
      ) {
        unavailable = true;
        continue;
      }
      target = mode;
      numerator *= BigInt(rate.from === currency ? rate.numerator : rate.denominator);
      denominator *= BigInt(rate.from === currency ? rate.denominator : rate.numerator);
    }
    const previous = targets.get(target);
    targets.set(
      target,
      previous
        ? {
            numerator: previous.numerator * denominator + numerator * previous.denominator,
            denominator: previous.denominator * denominator,
          }
        : { numerator, denominator },
    );
  }
  for (const [currency, exact] of targets) {
    const rounded = (exact.numerator + exact.denominator / 2n) / exact.denominator;
    if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) unavailable = true;
    else values.push(money(Number(rounded), currency));
  }
  return { values: unavailable ? [] : values, unavailable };
}
export function subscriptionSummary(
  rows: readonly SubscriptionRow[],
  snapshot: DemoSnapshot,
  mode: FinancePreferences['currencyMode'],
  rate: ExchangeRate | null,
) {
  const active = rows.filter((row) => row.profile.status === 'active');
  return {
    count: active.length,
    ...equivalentAmounts(
      active.map((row) => row.fact),
      snapshot,
      mode,
      rate,
    ),
    next:
      [...active].sort(
        (a, b) =>
          a.fact.nextExpectedOn.localeCompare(b.fact.nextExpectedOn) ||
          a.profile.id.localeCompare(b.profile.id),
      )[0] ?? null,
  };
}
