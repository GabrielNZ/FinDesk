import { money, subtractMoney, type Money, type ExchangeRate } from '../domain/money';
import type { CivilDate } from '../domain/civil-date';
import type { DemoSnapshot, FinancePreferences } from '../shared/storage-api';
import { presentCardMoney } from './card-invoices';
import type { SubscriptionRow } from './subscriptions';

export interface SubscriptionPricePoint {
  readonly id: string;
  readonly on: CivilDate;
  readonly kind: 'recorded' | 'expected';
  readonly original: Money;
  readonly amount: Money;
  readonly source: string;
}
export interface SubscriptionPriceChart {
  readonly status: 'ready' | 'empty' | 'unavailable';
  readonly points: readonly SubscriptionPricePoint[];
  readonly count: number;
  readonly comparison: {
    readonly previous: SubscriptionPricePoint;
    readonly latest: SubscriptionPricePoint;
    readonly difference: Money;
    readonly percentTenths: number | null;
  } | null;
}

/** D207/D208: observações individuais; previsão cadastrada não entra na comparação. */
export function subscriptionPriceChart(
  row: SubscriptionRow,
  snapshot: DemoSnapshot,
  mode: FinancePreferences['currencyMode'],
  rate: ExchangeRate | null,
): SubscriptionPriceChart {
  const recorded = row.history
    .filter((item) => item.on <= snapshot.asOf)
    .map((item) => ({ ...item, kind: 'recorded' as const }))
    .sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
  const base = { count: recorded.length, comparison: null, points: [] };
  try {
    const raw = [
      ...recorded,
      ...(row.profile.status === 'active'
        ? [
            {
              id: 'expected',
              on: row.fact.nextExpectedOn,
              kind: 'expected' as const,
              original: row.fact.billingAmount,
              source: 'Próxima cobrança cadastrada',
            },
          ]
        : []),
    ];
    const points: SubscriptionPricePoint[] = [];
    for (const item of raw) {
      if (item.original.currency !== row.fact.billingAmount.currency)
        return { ...base, status: 'unavailable' };
      const original = money(item.original.minorUnits, item.original.currency);
      const amount = presentCardMoney(original, mode, snapshot.asOf, rate);
      if (!amount) return { ...base, status: 'unavailable' };
      points.push({
        id: item.id,
        on: item.on,
        kind: item.kind,
        original,
        amount,
        source: item.source,
      });
    }
    const observed = points.filter((point) => point.kind === 'recorded');
    const latest = observed.at(-1),
      previous = observed.at(-2);
    let comparison: SubscriptionPriceChart['comparison'] = null;
    if (
      latest &&
      previous &&
      latest.on !== previous.on &&
      observed.filter((point) => point.on === previous.on).length === 1
    ) {
      const originalDifference = subtractMoney(latest.original, previous.original);
      const difference = presentCardMoney(originalDifference, mode, snapshot.asOf, rate);
      if (!difference) return { ...base, status: 'unavailable' };
      let percentTenths: number | null = null;
      if (previous.original.minorUnits > 0) {
        const numerator = BigInt(originalDifference.minorUnits) * 1000n;
        const denominator = BigInt(previous.original.minorUnits);
        const sign = numerator < 0n ? -1n : 1n;
        const rounded = ((numerator * sign + denominator / 2n) / denominator) * sign;
        if (
          rounded <= BigInt(Number.MAX_SAFE_INTEGER) &&
          rounded >= BigInt(Number.MIN_SAFE_INTEGER)
        )
          percentTenths = Number(rounded);
      }
      comparison = { previous, latest, difference, percentTenths };
    }
    return {
      status: points.length ? 'ready' : 'empty',
      points,
      count: recorded.length,
      comparison,
    };
  } catch {
    return { ...base, status: 'unavailable' };
  }
}

export function subscriptionPriceGeometry(data: SubscriptionPriceChart) {
  const times = data.points.map((point) => Date.parse(`${point.on}T12:00:00Z`));
  const start = Math.min(...times),
    end = Math.max(...times);
  const maximum = Math.max(1, ...data.points.map((point) => point.amount.minorUnits));
  const points = data.points.map((point, index) => ({
    ...point,
    x: end === start ? 150 : 8 + ((times[index]! - start) / (end - start)) * 284,
    y: 90 - (point.amount.minorUnits / maximum) * 72,
  }));
  const observed = points.filter((point) => point.kind === 'recorded');
  let path = '';
  let previous: (typeof observed)[number] | undefined;
  for (const point of observed) {
    const unique = observed.filter((item) => item.on === point.on).length === 1;
    path += `${previous && unique ? 'L' : 'M'}${point.x} ${point.y} `;
    previous = unique ? point : undefined;
  }
  const currency = points[0]?.amount.currency ?? 'BRL';
  const labels = [...new Set(points.map((point) => point.on))].sort();
  const dates =
    labels.length <= 3
      ? labels
      : [labels[0]!, labels[Math.floor(labels.length / 2)]!, labels.at(-1)!];
  return {
    points,
    path,
    ticks: [maximum, Math.round(maximum / 2), 0].map((value) => ({
      value: money(value, currency),
      y: 90 - (value / maximum) * 72,
    })),
    labels: dates.map((on) => ({ on, x: points.find((point) => point.on === on)!.x })),
  };
}
