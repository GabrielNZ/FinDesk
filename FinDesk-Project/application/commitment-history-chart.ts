import { validateFacts } from '../domain/finance';
import { addMoney, money, type Money, type ExchangeRate } from '../domain/money';
import { civilDate, calendarMonth, type CivilDate, type DateRange } from '../domain/civil-date';
import type { DemoSnapshot, FinancePreferences } from '../shared/storage-api';
import { presentCardMoney } from './card-invoices';

export type CommitmentChartMode = 'cumulative' | 'payment';
export interface HistoryPayment {
  readonly id: string;
  readonly on: CivilDate;
  readonly dueOn: CivilDate;
  readonly amount: Money;
  readonly original: Money;
}
export interface HistoryPaymentDay {
  readonly on: CivilDate;
  readonly payments: readonly HistoryPayment[];
  readonly cumulative: Money;
}
export interface CommitmentHistoryChart {
  readonly status: 'ready' | 'empty' | 'missing-value' | 'precision' | 'conversion';
  readonly count: number;
  readonly range: DateRange | null;
  readonly days: readonly HistoryPaymentDay[];
  readonly total: Money | null;
  readonly gaps: readonly DateRange[];
}
const monthIndex = (on: CivilDate) => Number(on.slice(0, 4)) * 12 + Number(on.slice(5, 7)) - 1;
const monthStart = (index: number) =>
  civilDate(
    `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}-01`,
  );

/** D201/D202: datas efetivas, valores registrados e soma original antes da conversão. */
export function commitmentHistoryChart(
  snapshot: DemoSnapshot,
  seriesId: string,
  mode: FinancePreferences['currencyMode'],
  rate: ExchangeRate | null,
): CommitmentHistoryChart {
  validateFacts(snapshot.facts);
  const series = snapshot.facts.commitmentSeries?.find((item) => item.id === seriesId);
  const facts: { id: string; on: CivilDate; dueOn: CivilDate; amount: Money | null }[] = [];
  if (series) {
    for (const record of series.priorHistory)
      if (record.paidOn !== null && record.paidOn <= snapshot.asOf)
        facts.push({
          id: `history:${record.id}`,
          on: record.paidOn,
          dueOn: record.dueOn,
          amount: record.amount,
        });
    for (const item of snapshot.facts.commitments ?? []) {
      if (item.seriesId !== series.id || item.paymentMovementId === null) continue;
      const movement = snapshot.facts.movements.find((row) => row.id === item.paymentMovementId);
      if (movement?.kind === 'expense' && movement.on <= snapshot.asOf)
        facts.push({
          id: `movement:${movement.id}`,
          on: movement.on,
          dueOn: item.dueOn,
          amount: money(-movement.delta.minorUnits, movement.delta.currency),
        });
    }
  }
  facts.sort((a, b) => a.on.localeCompare(b.on) || a.id.localeCompare(b.id));
  const base: CommitmentHistoryChart = {
    status: 'empty',
    count: facts.length,
    range: facts.length ? { start: facts[0]!.on, end: facts.at(-1)!.on } : null,
    days: [],
    total: null,
    gaps: [],
  };
  if (!series || !facts.length) return base;
  if (facts.some((item) => item.amount === null)) return { ...base, status: 'missing-value' };
  const currency = snapshot.facts.accounts.find((item) => item.id === series.accountId)!
    .openingBalance.currency;
  try {
    let sum = money(0, currency);
    const days: HistoryPaymentDay[] = [];
    for (const fact of facts) {
      sum = addMoney(sum, fact.amount!);
      const shown = presentCardMoney(fact.amount, mode, snapshot.asOf, rate);
      const cumulative = presentCardMoney(sum, mode, snapshot.asOf, rate);
      if (!shown || !cumulative) return { ...base, status: 'conversion' };
      const payment: HistoryPayment = {
        id: fact.id,
        on: fact.on,
        dueOn: fact.dueOn,
        amount: shown,
        original: fact.amount!,
      };
      const previous = days.at(-1);
      if (previous?.on === fact.on)
        days[days.length - 1] = {
          ...previous,
          payments: [...previous.payments, payment],
          cumulative,
        };
      else days.push({ on: fact.on, payments: [payment], cumulative });
    }
    const gaps: DateRange[] = [];
    if (series.frequency === 'monthly') {
      for (let i = 1; i < days.length; i++) {
        const a = monthIndex(days[i - 1]!.on),
          b = monthIndex(days[i]!.on);
        if (b - a > 1)
          gaps.push({ start: monthStart(a + 1), end: calendarMonth(monthStart(b - 1)).end });
      }
    }
    return { ...base, status: 'ready', days, total: days.at(-1)!.cumulative, gaps };
  } catch {
    return { ...base, status: 'precision' };
  }
}

export interface HistoryChartGeometry {
  readonly path: string;
  readonly area: string;
  readonly points: readonly { x: number; y: number; day: number; payment: number | null }[];
  readonly ticks: readonly { value: Money; y: number }[];
  readonly labels: readonly { on: CivilDate; x: number }[];
  readonly gaps: readonly { range: DateRange; x: number; width: number }[];
}
const time = (on: CivilDate) => new Date(`${on}T12:00:00Z`).getTime();
/** Geometria visual; cálculos financeiros permanecem nos centavos inteiros acima. */
export function historyChartGeometry(
  data: CommitmentHistoryChart,
  mode: CommitmentChartMode,
): HistoryChartGeometry {
  const empty: HistoryChartGeometry = {
    path: '',
    area: '',
    points: [],
    ticks: [],
    labels: [],
    gaps: [],
  };
  if (data.status !== 'ready' || !data.range || !data.total) return empty;
  const start = time(data.range.start),
    span = time(data.range.end) - start;
  const x = (on: CivilDate) => (span ? 4 + ((time(on) - start) / span) * 292 : 150);
  let maximum = 0;
  for (const day of data.days) {
    if (mode === 'cumulative') maximum = Math.max(maximum, day.cumulative.minorUnits);
    else for (const item of day.payments) maximum = Math.max(maximum, item.amount.minorUnits);
  }
  const scale = maximum || 100,
    currency = data.total.currency;
  const y = (amount: Money) =>
    92 - Number((BigInt(amount.minorUnits) * 8400n) / BigInt(scale)) / 100;
  const points: { x: number; y: number; day: number; payment: number | null }[] = [];
  let path = '';
  data.days.forEach((day, index) => {
    const at = x(day.on),
      previous = data.days[index - 1];
    if (mode === 'cumulative') {
      const height = y(day.cumulative);
      path += index
        ? ` H${at.toFixed(2)} V${height.toFixed(2)}`
        : `M${at.toFixed(2)} ${height.toFixed(2)}`;
      points.push({ x: at, y: height, day: index, payment: null });
    } else {
      const gap =
        previous && data.gaps.some((range) => range.start > previous.on && range.end < day.on);
      day.payments.forEach((payment, paymentIndex) => {
        const height = y(payment.amount),
          connect = previous && previous.payments.length === 1 && day.payments.length === 1 && !gap;
        path += `${connect ? ' L' : ' M'}${at.toFixed(2)} ${height.toFixed(2)}`;
        points.push({ x: at, y: height, day: index, payment: paymentIndex });
      });
    }
  });
  const area =
    mode === 'cumulative' && data.days.length > 1
      ? `${path} L${x(data.range.end).toFixed(2)} 92 H${x(data.range.start).toFixed(2)} Z`
      : '';
  const indices = [
    ...new Set([
      0,
      Math.round((data.days.length - 1) / 3),
      Math.round(((data.days.length - 1) * 2) / 3),
      data.days.length - 1,
    ]),
  ];
  return {
    path,
    area,
    points,
    ticks: [scale, Math.floor(scale / 2), 0].map((value) => ({
      value: money(value, currency),
      y: y(money(value, currency)),
    })),
    labels: indices.map((index) => ({ on: data.days[index]!.on, x: x(data.days[index]!.on) })),
    gaps: data.gaps.map((range) => ({
      range,
      x: x(range.start),
      width: Math.max(0, x(range.end) - x(range.start)),
    })),
  };
}
