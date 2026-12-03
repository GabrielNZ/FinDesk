import { adjacentCivilDate, civilDate, type DateRange } from '../domain/civil-date';
import {
  MANUAL_SERIES_SOURCE,
  scheduledOccurrence,
  scheduledOccurrences,
  scheduledReference,
  scheduledDueOn,
  recordedScheduledOccurrence,
} from '../domain/commitment-schedule';
import type { CommitmentOccurrence, CommitmentSeries } from '../domain/finance-facts';
import { money } from '../domain/money';
import type { CategoryState } from '../shared/categories';
import type { CreateCommitmentSeries, CommitmentCreated } from '../shared/commitments';
import type { DemoSnapshot } from '../shared/storage-api';
import { parseCreateCommitment } from './commitment-creation';
import { editableCommitment, parseCommitmentEditId } from './commitment-editing';

export function parseCreateCommitmentSeries(value: unknown): CreateCommitmentSeries {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !==
      'accountId,amountMinor,categoryId,destination,firstOn,frequency,name,requestId,until'
  )
    throw new Error('Série inválida.');
  const { firstOn, until, frequency, ...base } = value as CreateCommitmentSeries;
  const checked = parseCreateCommitment({ ...base, dueOn: firstOn });
  if (!['monthly', 'annual'].includes(frequency)) throw new Error('Frequência inválida.');
  if (until !== null && civilDate(until) < checked.dueOn)
    throw new Error('O término deve ser igual ou posterior ao primeiro vencimento.');
  const { dueOn, ...fields } = checked;
  return { ...fields, firstOn: dueOn, until, frequency };
}
export function planCommitmentSeries(
  snapshot: DemoSnapshot,
  categories: CategoryState,
  value: CreateCommitmentSeries,
  seriesId: string,
): CommitmentCreated {
  const input = parseCreateCommitmentSeries(value);
  const account = snapshot.facts.accounts.find((item) => item.id === input.accountId);
  if (
    !account ||
    input.firstOn < snapshot.asOf ||
    input.firstOn < account.openingOn ||
    !snapshot.facts.commitmentSeries ||
    snapshot.facts.commitmentSeries.length >= 1000 ||
    (input.categoryId !== null &&
      !categories.categories.some((item) => item.id === input.categoryId)) ||
    snapshot.facts.commitmentSeries.some(
      (item) =>
        item.id === seriesId ||
        (item.origin.sourceId === MANUAL_SERIES_SOURCE &&
          item.origin.externalId === input.requestId),
    )
  )
    throw new Error('Confira os dados e o primeiro vencimento da série.');
  const series: CommitmentSeries = {
    id: seriesId,
    accountId: input.accountId,
    destination: input.destination,
    categoryId: input.categoryId,
    frequency: input.frequency,
    priorHistory: [],
    origin: { kind: 'manual', sourceId: MANUAL_SERIES_SOURCE, externalId: input.requestId },
    schedule: {
      name: input.name,
      firstOn: input.firstOn,
      until: input.until,
      amount: money(input.amountMinor, account.openingBalance.currency),
    },
  };
  return {
    commitmentId: scheduledOccurrence(series, input.firstOn).id,
    snapshot: {
      ...snapshot,
      formatVersion: snapshot.formatVersion >= 6 ? snapshot.formatVersion : 5,
      facts: { ...snapshot.facts, commitmentSeries: [...snapshot.facts.commitmentSeries, series] },
    },
  };
}
export function parsePayableCommitmentId(value: unknown): string {
  if (typeof value === 'string' && scheduledReference(value)) return value;
  return parseCommitmentEditId(value);
}
export function scheduledCommitment(
  snapshot: DemoSnapshot,
  id: string,
): CommitmentOccurrence | null {
  const reference = scheduledReference(id);
  if (!reference) return null;
  const series = snapshot.facts.commitmentSeries?.find((item) => item.id === reference.seriesId);
  return series?.schedule && scheduledDueOn(series, reference.on) === reference.on
    ? scheduledOccurrence(series, reference.on)
    : null;
}
export function payableSnapshot(snapshot: DemoSnapshot, id: string): DemoSnapshot {
  if (snapshot.facts.commitments?.some((item) => item.id === id)) return snapshot;
  const item = scheduledCommitment(snapshot, id);
  if (!item) return snapshot;
  return {
    ...snapshot,
    facts: { ...snapshot.facts, commitments: [...snapshot.facts.commitments!, item] },
  };
}
export function isScheduledCommitment(snapshot: DemoSnapshot, item: CommitmentOccurrence): boolean {
  if (item.nature !== 'planned' || item.origin.sourceId !== MANUAL_SERIES_SOURCE) return false;
  const series = snapshot.facts.commitmentSeries?.find((row) => row.id === item.seriesId);
  const expected = series?.schedule
    ? recordedScheduledOccurrence(series, item.dueOn, item.ruleRevisionId)
    : null;
  return (
    !!expected &&
    expected.seriesId === item.seriesId &&
    expected.accountId === item.accountId &&
    expected.amount?.minorUnits === item.amount?.minorUnits &&
    expected.amount?.currency === item.amount?.currency
  );
}
export function payableCommitment(snapshot: DemoSnapshot, item: CommitmentOccurrence): boolean {
  return (
    editableCommitment(item) ||
    (item.paymentMovementId === null && isScheduledCommitment(snapshot, item))
  );
}
export function projectedCommitments(
  snapshot: DemoSnapshot,
  range: DateRange,
): readonly CommitmentOccurrence[] {
  const stored = new Set(snapshot.facts.commitments?.map((item) => item.id));
  const result = new Map<string, CommitmentOccurrence>();
  for (const series of snapshot.facts.commitmentSeries ?? []) {
    if (!series.schedule) continue;
    for (const item of scheduledOccurrences(series, range))
      if (!stored.has(item.id)) result.set(item.id, item);
    const beforeRange = adjacentCivilDate(range.start, -1),
      beforeToday = adjacentCivilDate(snapshot.asOf, -1);
    const end =
      beforeRange && beforeToday ? (beforeRange < beforeToday ? beforeRange : beforeToday) : null;
    if (end && end >= series.schedule.firstOn)
      for (const item of scheduledOccurrences(series, { start: series.schedule.firstOn, end }))
        if (!stored.has(item.id)) result.set(item.id, item);
  }
  return [...result.values()];
}
