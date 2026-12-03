import { civilDate } from '../domain/civil-date';
import {
  MANUAL_SERIES_SOURCE,
  nextScheduledOn,
  scheduledDueOn,
} from '../domain/commitment-schedule';
import type { CommitmentSeries } from '../domain/finance-facts';
import { money } from '../domain/money';
import type { DemoSnapshot } from '../shared/storage-api';
import type { CategoryState } from '../shared/categories';
import type { ChangeCommitmentSeries } from '../shared/commitments';
import { parseCommitmentEditId } from './commitment-editing';
import { parseCreateCommitment } from './commitment-creation';

export function managedSeries(snapshot: DemoSnapshot, id: string): CommitmentSeries {
  const series = snapshot.facts.commitmentSeries?.find((item) => item.id === id);
  if (
    !series?.schedule ||
    series.origin.kind !== 'manual' ||
    series.origin.sourceId !== MANUAL_SERIES_SOURCE
  )
    throw new Error('Recorrência indisponível para gestão.');
  return series;
}
export function parseSeriesChange(value: unknown): ChangeCommitmentSeries {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !== 'change,expectedToken,requestId,seriesId'
  )
    throw new Error('Alteração de recorrência inválida.');
  const data = value as ChangeCommitmentSeries;
  const requestId = parseCommitmentEditId(data.requestId),
    seriesId = parseCommitmentEditId(data.seriesId);
  if (typeof data.expectedToken !== 'string' || !/^[0-9a-f]{64}$/u.test(data.expectedToken))
    throw new Error('Versão inválida.');
  const change = data.change;
  if (!change || typeof change !== 'object' || Array.isArray(change))
    throw new Error('Alteração inválida.');
  if (
    (change.mode === 'pause' || change.mode === 'resume') &&
    Object.keys(change).sort().join(',') === 'from,mode'
  )
    return {
      requestId,
      seriesId,
      expectedToken: data.expectedToken,
      change: { mode: change.mode, from: civilDate(change.from) },
    };
  if (change.mode === 'end' && Object.keys(change).sort().join(',') === 'mode,until')
    return {
      requestId,
      seriesId,
      expectedToken: data.expectedToken,
      change: { mode: 'end', until: civilDate(change.until) },
    };
  if (
    change.mode === 'edit' &&
    Object.keys(change).sort().join(',') === 'amountMinor,categoryId,destination,from,mode,name'
  ) {
    const checked = parseCreateCommitment({
      requestId,
      accountId: seriesId,
      name: change.name,
      amountMinor: change.amountMinor,
      dueOn: change.from,
      destination: change.destination,
      categoryId: change.categoryId,
    });
    return {
      requestId,
      seriesId,
      expectedToken: data.expectedToken,
      change: {
        mode: 'edit',
        from: checked.dueOn,
        name: checked.name,
        amountMinor: checked.amountMinor,
        destination: checked.destination,
        categoryId: checked.categoryId,
      },
    };
  }
  throw new Error('Alteração inválida.');
}
export function planSeriesChange(
  snapshot: DemoSnapshot,
  categories: CategoryState,
  value: ChangeCommitmentSeries,
): DemoSnapshot {
  const input = parseSeriesChange(value),
    series = managedSeries(snapshot, input.seriesId),
    change = input.change;
  let next: CommitmentSeries;
  if (change.mode === 'end') {
    if (
      series.management?.endedOn ||
      change.until < snapshot.asOf ||
      (series.schedule!.until && change.until > series.schedule!.until)
    )
      throw new Error('Confira o término. A recorrência não pode ser reaberta nesta etapa.');
    next = {
      ...series,
      management: {
        ...series.management,
        revisions: series.management?.revisions ?? [],
        endedOn: change.until,
      },
    };
  } else if (change.mode === 'edit') {
    if (
      change.from < snapshot.asOf ||
      scheduledDueOn(series, change.from) !== change.from ||
      (series.management?.revisions.length ?? 0) >= 1000 ||
      (change.categoryId !== null &&
        !categories.categories.some((item) => item.id === change.categoryId))
    )
      throw new Error('Escolha um vencimento vigente na referência ou depois e confira os campos.');
    next = {
      ...series,
      management: {
        ...series.management,
        endedOn: series.management?.endedOn ?? null,
        revisions: [
          ...(series.management?.revisions ?? []),
          {
            id: input.requestId,
            from: change.from,
            name: change.name,
            destination: change.destination,
            categoryId: change.categoryId,
            amount: money(change.amountMinor, series.schedule!.amount.currency),
          },
        ],
      },
    };
  } else {
    const pauses = series.management?.pauses ?? [],
      last = pauses.at(-1);
    if (
      series.management?.endedOn ||
      change.from < snapshot.asOf ||
      (series.schedule!.until !== null && change.from > series.schedule!.until)
    )
      throw new Error('Confira a data. Uma recorrência encerrada não pode ser retomada.');
    if (change.mode === 'pause') {
      if (
        pauses.length >= 1000 ||
        (last && (last.until === null || change.from < last.until)) ||
        !nextScheduledOn(series, change.from)
      )
        throw new Error(
          'Escolha uma data após a retomada anterior e com vencimento futuro vigente.',
        );
      next = {
        ...series,
        management: {
          endedOn: null,
          revisions: series.management?.revisions ?? [],
          pauses: [...pauses, { id: input.requestId, from: change.from, until: null }],
        },
      };
    } else {
      if (!last || last.until !== null || change.from < last.from)
        throw new Error('Escolha uma retomada igual ou posterior ao início da pausa aberta.');
      next = {
        ...series,
        management: {
          ...series.management!,
          pauses: pauses.map((pause) =>
            pause.id === last.id ? { ...pause, until: change.from } : pause,
          ),
        },
      };
      if (!nextScheduledOn(next, change.from))
        throw new Error('Não há vencimento vigente após essa retomada. Confira o término.');
    }
  }
  return {
    ...snapshot,
    formatVersion:
      change.mode === 'pause' || change.mode === 'resume' || snapshot.formatVersion === 7 ? 7 : 6,
    facts: {
      ...snapshot.facts,
      commitmentSeries: snapshot.facts.commitmentSeries!.map((item) =>
        item.id === next.id ? next : item,
      ),
    },
  };
}
