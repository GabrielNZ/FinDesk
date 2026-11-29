import { civilDate } from '../domain/civil-date';
import { money } from '../domain/money';
import type { DemoSnapshot } from '../shared/storage-api';
import type { CategoryState } from '../shared/categories';
import type { CreateCommitment, CommitmentCreated } from '../shared/commitments';

const keys = 'accountId,amountMinor,categoryId,destination,dueOn,name,requestId';

export function parseCreateCommitment(value: unknown): CreateCommitment {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new RangeError('Pedido inválido.');
  const data = value as Record<string, unknown>;
  if (Object.keys(data).sort().join(',') !== keys) throw new RangeError('Campos inválidos.');
  if (
    typeof data['requestId'] !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      data['requestId'],
    )
  )
    throw new RangeError('Identificador inválido.');
  if (
    typeof data['accountId'] !== 'string' ||
    !data['accountId'].trim() ||
    data['accountId'].length > 160
  )
    throw new RangeError('Conta inválida.');
  if (
    typeof data['name'] !== 'string' ||
    !data['name'].trim() ||
    data['name'].length > 120 ||
    /\p{Cc}/u.test(data['name'])
  )
    throw new RangeError('Nome inválido.');
  if (
    data['destination'] !== null &&
    (typeof data['destination'] !== 'string' ||
      !data['destination'].trim() ||
      data['destination'].length > 160 ||
      /\p{Cc}/u.test(data['destination']))
  )
    throw new RangeError('Destino inválido.');
  if (
    data['categoryId'] !== null &&
    (typeof data['categoryId'] !== 'string' ||
      !data['categoryId'].trim() ||
      data['categoryId'].length > 160)
  )
    throw new RangeError('Categoria inválida.');
  const dueOn = civilDate(data['dueOn'] as string);
  if (!Number.isSafeInteger(data['amountMinor']) || (data['amountMinor'] as number) <= 0)
    throw new RangeError('Valor inválido.');
  return {
    requestId: data['requestId'],
    accountId: data['accountId'],
    dueOn,
    amountMinor: data['amountMinor'] as number,
    name: data['name'].trim(),
    destination: data['destination'] === null ? null : (data['destination'] as string).trim(),
    categoryId: data['categoryId'] as string | null,
  };
}

export function planCommitment(
  snapshot: DemoSnapshot,
  categories: CategoryState,
  request: CreateCommitment,
  commitmentId: string,
): CommitmentCreated {
  const input = parseCreateCommitment(request);
  const account = snapshot.facts.accounts.find((item) => item.id === input.accountId);
  if (
    !account ||
    snapshot.facts.commitments === undefined ||
    snapshot.facts.commitments.length >= 10000
  )
    throw new RangeError('Conta ou data incompatível.');
  if (
    input.categoryId !== null &&
    !categories.categories.some((item) => item.id === input.categoryId)
  )
    throw new RangeError('Categoria não encontrada.');
  const amount = money(input.amountMinor, account.openingBalance.currency);
  const existing = snapshot.facts.commitments.find(
    (item) =>
      item.origin.kind === 'manual' &&
      item.origin.sourceId === 'findesk-manual-commitment' &&
      item.origin.externalId === input.requestId,
  );
  if (existing) {
    if (
      existing.accountId !== input.accountId ||
      existing.dueOn !== input.dueOn ||
      existing.name !== input.name ||
      existing.amount?.minorUnits !== input.amountMinor ||
      (existing.destination ?? null) !== input.destination ||
      (existing.categoryId ?? null) !== input.categoryId
    )
      throw new RangeError('Pedido repetido com conteúdo diferente.');
    return { commitmentId: existing.id, snapshot };
  }
  if (snapshot.facts.commitments.some((item) => item.id === commitmentId))
    throw new RangeError('Identificador repetido.');
  return {
    commitmentId,
    snapshot: {
      ...snapshot,
      facts: {
        ...snapshot.facts,
        commitments: [
          ...snapshot.facts.commitments,
          {
            id: commitmentId,
            seriesId: null,
            name: input.name,
            accountId: input.accountId,
            dueOn: input.dueOn,
            amount,
            destination: input.destination,
            categoryId: input.categoryId,
            paymentMovementId: null,
            origin: {
              kind: 'manual',
              sourceId: 'findesk-manual-commitment',
              externalId: input.requestId,
            },
          },
        ],
      },
    },
  };
}
