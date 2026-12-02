import type { CommitmentOccurrence } from '../domain/finance-facts';
import { validateFacts } from '../domain/finance';
import type { DemoSnapshot } from '../shared/storage-api';
import type { CorrectCommitmentPayment } from '../shared/commitments';
import { editableCommitment, parseCommitmentEditId } from './commitment-editing';
import { commitmentPaymentCandidates } from './commitment-payment';
import { isScheduledCommitment, parsePayableCommitmentId } from './commitment-series';

export function correctableCommitmentPayment(
  item: CommitmentOccurrence,
  snapshot?: DemoSnapshot,
): boolean {
  return (
    item.paymentMovementId !== null &&
    (editableCommitment({ ...item, paymentMovementId: null }) ||
      (!!snapshot && isScheduledCommitment(snapshot, item)))
  );
}
export function parseCommitmentPaymentCorrection(value: unknown): CorrectCommitmentPayment {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !== 'commitmentId,correction,expectedToken,requestId'
  )
    throw new Error('Correção inválida.');
  const data = value as CorrectCommitmentPayment;
  const requestId = parseCommitmentEditId(data.requestId),
    commitmentId = parsePayableCommitmentId(data.commitmentId);
  if (typeof data.expectedToken !== 'string' || !/^[0-9a-f]{64}$/u.test(data.expectedToken))
    throw new Error('Versão inválida.');
  const correction = data.correction;
  if (!correction || typeof correction !== 'object' || Array.isArray(correction))
    throw new Error('Correção inválida.');
  if (correction.mode === 'unlink' && Object.keys(correction).join(',') === 'mode')
    return {
      requestId,
      commitmentId,
      expectedToken: data.expectedToken,
      correction: { mode: 'unlink' },
    };
  if (
    correction.mode === 'replace' &&
    Object.keys(correction).sort().join(',') === 'mode,movementId' &&
    typeof correction.movementId === 'string' &&
    !!correction.movementId.trim() &&
    correction.movementId.length <= 160 &&
    !/\p{Cc}/u.test(correction.movementId)
  )
    return {
      requestId,
      commitmentId,
      expectedToken: data.expectedToken,
      correction: { mode: 'replace', movementId: correction.movementId },
    };
  throw new Error('Correção inválida.');
}
export function commitmentPaymentCorrectionCandidates(snapshot: DemoSnapshot, id: string) {
  const item = snapshot.facts.commitments?.find((row) => row.id === id);
  if (!item || !correctableCommitmentPayment(item, snapshot))
    throw new Error('Vínculo indisponível para correção.');
  const unlinked: DemoSnapshot = {
    ...snapshot,
    facts: {
      ...snapshot.facts,
      commitments: snapshot.facts.commitments!.map((row) =>
        row.id === id ? { ...row, paymentMovementId: null } : row,
      ),
    },
  };
  return commitmentPaymentCandidates(unlinked, id).filter(
    (movement) => movement.id !== item.paymentMovementId,
  );
}
export function planCommitmentPaymentCorrection(
  snapshot: DemoSnapshot,
  value: CorrectCommitmentPayment,
) {
  const input = parseCommitmentPaymentCorrection(value);
  const candidates = commitmentPaymentCorrectionCandidates(snapshot, input.commitmentId);
  const item = snapshot.facts.commitments!.find((row) => row.id === input.commitmentId)!;
  const movementId = input.correction.mode === 'replace' ? input.correction.movementId : null;
  if (movementId !== null && !candidates.some((movement) => movement.id === movementId))
    throw new Error('Despesa incompatível ou já vinculada.');
  const next: DemoSnapshot = {
    ...snapshot,
    facts: {
      ...snapshot.facts,
      commitments: snapshot.facts.commitments!.map((row) =>
        row.id === item.id ? { ...row, paymentMovementId: movementId } : row,
      ),
    },
  };
  validateFacts(next.facts);
  return { snapshot: next, previousMovementId: item.paymentMovementId!, movementId };
}
