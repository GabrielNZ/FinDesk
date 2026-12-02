import { civilDate, monthlyCivilDate, type CivilDate, type DateRange } from './civil-date';
import type { CommitmentOccurrence, CommitmentSeries } from './finance-facts';

export const MANUAL_SERIES_SOURCE = 'findesk-manual-series';
export function scheduledId(seriesId: string, on: CivilDate): string {
  return `recurring:${seriesId}:${on}`;
}
export function scheduledReference(id: string): { seriesId: string; on: CivilDate } | null {
  const match =
    /^recurring:([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}):(\d{4}-\d{2}-\d{2})$/iu.exec(
      id,
    );
  return match ? { seriesId: match[1]!, on: civilDate(match[2]!) } : null;
}
export function scheduledDueOn(series: CommitmentSeries, month: CivilDate): CivilDate | null {
  const rule = series.schedule;
  if (!rule || series.origin.kind !== 'manual' || series.origin.sourceId !== MANUAL_SERIES_SOURCE)
    return null;
  civilDate(month);
  civilDate(rule.firstOn);
  if (series.frequency === 'annual' && month.slice(5, 7) !== rule.firstOn.slice(5, 7)) return null;
  const on = monthlyCivilDate(month, Number(rule.firstOn.slice(8, 10)));
  return on >= rule.firstOn && (rule.until === null || on <= rule.until) ? on : null;
}
export function scheduledOccurrence(series: CommitmentSeries, on: CivilDate): CommitmentOccurrence {
  if (scheduledDueOn(series, on) !== on) throw new Error('Vencimento fora da regra da série.');
  const id = scheduledId(series.id, on);
  return {
    id,
    nature: 'planned',
    seriesId: series.id,
    name: series.schedule!.name,
    accountId: series.accountId,
    dueOn: on,
    amount: series.schedule!.amount,
    destination: series.destination,
    categoryId: series.categoryId,
    paymentMovementId: null,
    origin: { kind: 'manual', sourceId: MANUAL_SERIES_SOURCE, externalId: id },
  };
}
export function scheduledOccurrences(
  series: CommitmentSeries,
  range: DateRange,
): readonly CommitmentOccurrence[] {
  civilDate(range.start);
  civilDate(range.end);
  if (range.start > range.end) return [];
  const start = Number(range.start.slice(0, 4)) * 12 + Number(range.start.slice(5, 7)) - 1;
  const end = Number(range.end.slice(0, 4)) * 12 + Number(range.end.slice(5, 7)) - 1;
  if (end - start > 1200) throw new RangeError('Consulte um intervalo menor para a agenda.');
  const rows: CommitmentOccurrence[] = [];
  for (let index = start; index <= end; index++) {
    const month = civilDate(
      `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}-01`,
    );
    const on = scheduledDueOn(series, month);
    if (on && on >= range.start && on <= range.end) rows.push(scheduledOccurrence(series, on));
  }
  return rows;
}
