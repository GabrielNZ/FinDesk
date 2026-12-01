import type { CommitmentOccurrence } from '../domain/finance-facts';
import { money } from '../domain/money';
import type { CategoryState } from '../shared/categories';
import type { EditCommitment } from '../shared/commitments';
import type { DemoSnapshot } from '../shared/storage-api';
import { parseCreateCommitment } from './commitment-creation';

export function editableCommitment(item: CommitmentOccurrence): boolean {
  return (
    item.origin.kind === 'manual' &&
    item.origin.sourceId === 'findesk-manual-commitment' &&
    !item.seriesId &&
    item.paymentMovementId === null &&
    item.amount !== null &&
    item.amount.minorUnits > 0
  );
}

export function parseCommitmentEditId(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value)
  )
    throw new Error('Compromisso inválido.');
  return value;
}

export function parseEditCommitment(value: unknown): EditCommitment {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !==
      'accountId,amountMinor,categoryId,commitmentId,destination,dueOn,expectedToken,name,requestId'
  )
    throw new Error('Edição inválida.');
  const { commitmentId, expectedToken, ...creation } = value as EditCommitment;
  if (typeof expectedToken !== 'string' || !/^[0-9a-f]{64}$/u.test(expectedToken))
    throw new Error('Versão inválida.');
  return {
    ...parseCreateCommitment(creation),
    commitmentId: parseCommitmentEditId(commitmentId),
    expectedToken,
  };
}

export function planCommitmentEdit(
  snapshot: DemoSnapshot,
  categories: CategoryState,
  value: EditCommitment,
): DemoSnapshot {
  const input = parseEditCommitment(value);
  const original = snapshot.facts.commitments?.find((item) => item.id === input.commitmentId);
  const account = snapshot.facts.accounts.find((item) => item.id === input.accountId);
  if (
    !original ||
    !editableCommitment(original) ||
    !account ||
    account.openingBalance.currency !== original.amount!.currency
  )
    throw new Error('Compromisso ou conta incompatível.');
  if (
    input.categoryId !== null &&
    !categories.categories.some((item) => item.id === input.categoryId)
  )
    throw new Error('Categoria inválida.');
  const edited: CommitmentOccurrence = {
    ...original,
    name: input.name,
    accountId: input.accountId,
    dueOn: input.dueOn,
    amount: money(input.amountMinor, original.amount!.currency),
    destination: input.destination,
    categoryId: input.categoryId,
  };
  return {
    ...snapshot,
    facts: {
      ...snapshot.facts,
      commitments: snapshot.facts.commitments!.map((item) =>
        item.id === original.id ? edited : item,
      ),
    },
  };
}
