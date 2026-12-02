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
export function scheduledDueOn(
  series: CommitmentSeries,
  month: CivilDate,
  recorded = false,
): CivilDate | null {
  const rule = series.schedule;
  if (!rule || series.origin.kind !== 'manual' || series.origin.sourceId !== MANUAL_SERIES_SOURCE)
    return null;
  civilDate(month);
  civilDate(rule.firstOn);
  if (series.frequency === 'annual' && month.slice(5, 7) !== rule.firstOn.slice(5, 7)) return null;
  const on = monthlyCivilDate(month, Number(rule.firstOn.slice(8, 10)));
  return on >= rule.firstOn &&
    (rule.until === null || on <= rule.until) &&
    (recorded || !series.management?.endedOn || on <= series.management.endedOn)
    ? on
    : null;
}
export function recordedScheduledOccurrence(
  series: CommitmentSeries,
  on: CivilDate,
  revisionId?: string,
): CommitmentOccurrence {
  if (scheduledDueOn(series, on, true) !== on)
    throw new Error('Vencimento fora da regra da série.');
  const revision = revisionId
    ? series.management?.revisions.find((item) => item.id === revisionId)
    : null;
  if (revisionId && (!revision || revision.from > on))
    throw new Error('Regra do vencimento inválida.');
  const id = scheduledId(series.id, on);
  return {
    id,
    nature: 'planned',
    ...(revision ? { ruleRevisionId: revision.id } : {}),
    seriesId: series.id,
    name: revision ? revision.name : series.schedule!.name,
    accountId: series.accountId,
    dueOn: on,
    amount: revision ? revision.amount : series.schedule!.amount,
    destination: revision ? revision.destination : series.destination,
    categoryId: revision ? revision.categoryId : series.categoryId,
    paymentMovementId: null,
    origin: { kind: 'manual', sourceId: MANUAL_SERIES_SOURCE, externalId: id },
  };
}
export function scheduledOccurrence(series: CommitmentSeries, on: CivilDate): CommitmentOccurrence {
  if (scheduledDueOn(series, on) !== on) throw new Error('Vencimento fora da regra da série.');
  const revision = [...(series.management?.revisions ?? [])]
    .reverse()
    .find((item) => item.from <= on);
  return recordedScheduledOccurrence(series, on, revision?.id);
}
export function nextScheduledOn(series: CommitmentSeries, from: CivilDate): CivilDate | null {
  if (!series.schedule) return null;
  civilDate(from);
  const start = from > series.schedule.firstOn ? from : series.schedule.firstOn;
  const base = Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1;
  for (let step = 0; step <= 12; step++) {
    const month = base + step,
      year = Math.floor(month / 12);
    if (year > 9999) return null;
    const on = scheduledDueOn(
      series,
      civilDate(`${String(year).padStart(4, '0')}-${String((month % 12) + 1).padStart(2, '0')}-01`),
    );
    if (on && on >= from) return on;
  }
  return null;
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
