import { civilDate } from '../domain/civil-date';
import { validateFacts } from '../domain/finance';
import type { DemoSnapshot } from '../shared/storage-api';
import type { RegisterCommitmentPayment } from '../shared/commitments';
import type { CategoryState } from '../shared/categories';
import type { MerchantCatalogue, CreateExpense } from '../shared/expenses';
import { parseCommitmentEditId } from './commitment-editing';
import { parsePayableCommitmentId, payableCommitment } from './commitment-series';
import { planExpense } from './expenses';

export function parseCommitmentPayment(value: unknown): RegisterCommitmentPayment {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !== 'commitmentId,expectedToken,payment,requestId'
  )
    throw new Error('Registro de pagamento inválido.');
  const data = value as RegisterCommitmentPayment;
  const requestId = parseCommitmentEditId(data.requestId),
    commitmentId = parsePayableCommitmentId(data.commitmentId);
  if (typeof data.expectedToken !== 'string' || !/^[0-9a-f]{64}$/u.test(data.expectedToken))
    throw new Error('Versão inválida.');
  const identifier = (id: unknown): id is string =>
    typeof id === 'string' && !!id.trim() && id.length <= 160 && !/\p{Cc}/u.test(id);
  const payment = data.payment;
  if (!payment || typeof payment !== 'object' || Array.isArray(payment))
    throw new Error('Pagamento inválido.');
  if (
    payment.mode === 'existing' &&
    Object.keys(payment).sort().join(',') === 'mode,movementId' &&
    identifier(payment.movementId)
  )
    return {
      requestId,
      commitmentId,
      expectedToken: data.expectedToken,
      payment: { mode: 'existing', movementId: payment.movementId },
    };
  if (
    payment.mode === 'new' &&
    Object.keys(payment).sort().join(',') === 'categoryId,mode,on' &&
    (payment.categoryId === null || identifier(payment.categoryId))
  )
    return {
      requestId,
      commitmentId,
      expectedToken: data.expectedToken,
      payment: { mode: 'new', on: civilDate(payment.on), categoryId: payment.categoryId },
    };
  throw new Error('Pagamento inválido.');
}

export function commitmentPaymentCandidates(snapshot: DemoSnapshot, id: string) {
  const item = snapshot.facts.commitments?.find((row) => row.id === id);
  if (!item || !payableCommitment(snapshot, item))
    throw new Error('Compromisso indisponível para pagamento.');
  const account = snapshot.facts.accounts.find((row) => row.id === item.accountId)!;
  const used = new Set(snapshot.facts.commitments?.map((row) => row.paymentMovementId));
  return snapshot.facts.movements
    .filter(
      (movement) =>
        movement.kind === 'expense' &&
        movement.accountId === item.accountId &&
        movement.delta.currency === item.amount!.currency &&
        movement.delta.minorUnits === -item.amount!.minorUnits &&
        movement.on > account.openingOn &&
        movement.on <= snapshot.asOf &&
        !used.has(movement.id),
    )
    .sort((a, b) => b.on.localeCompare(a.on) || a.id.localeCompare(b.id));
}

export function planCommitmentPayment(
  snapshot: DemoSnapshot,
  categories: CategoryState,
  merchants: MerchantCatalogue,
  value: RegisterCommitmentPayment,
  movementId: string,
  expenseRequestId: string,
) {
  const input = parseCommitmentPayment(value);
  const candidates = commitmentPaymentCandidates(snapshot, input.commitmentId);
  const item = snapshot.facts.commitments!.find((row) => row.id === input.commitmentId)!;
  let next = { snapshot, categories, merchants };
  let expenseRequest: CreateExpense | null = null;
  if (input.payment.mode === 'existing') {
    const selectedId = input.payment.movementId;
    if (!candidates.some((movement) => movement.id === selectedId))
      throw new Error('Despesa incompatível ou já vinculada.');
    movementId = selectedId;
  } else {
    expenseRequest = {
      requestId: expenseRequestId,
      accountId: item.accountId,
      on: input.payment.on,
      amountMinor: item.amount!.minorUnits,
      description: item.name,
      merchant: { mode: 'none' },
      classification: { mode: 'manual', categoryId: input.payment.categoryId },
    };
    next = planExpense(
      snapshot,
      categories,
      merchants,
      expenseRequest,
      movementId,
      expenseRequestId,
    );
  }
  const paid: DemoSnapshot = {
    ...next.snapshot,
    facts: {
      ...next.snapshot.facts,
      commitments: next.snapshot.facts.commitments!.map((row) =>
        row.id === item.id ? { ...row, paymentMovementId: movementId } : row,
      ),
    },
  };
  validateFacts(paid.facts);
  return { ...next, snapshot: paid, movementId, expenseRequest };
}
