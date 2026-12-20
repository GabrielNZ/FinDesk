import { civilDate } from '../../domain/civil-date';
import {
  parseCreateSubscription,
  parseEditSubscription,
  parseSubscriptionId,
} from '../../application/subscription-creation';
import { validateFacts } from '../../domain/finance';
import { snapshotShape } from './snapshot-shape';
import { parseCommitmentPreferences } from '../../application/commitment-preferences';
import { parseCreateCommitment } from '../../application/commitment-creation';
import { parseEditCommitment, parseCommitmentEditId } from '../../application/commitment-editing';
import { parseCommitmentPayment } from '../../application/commitment-payment';
import { parseCommitmentPaymentCorrection } from '../../application/commitment-payment-correction';
import {
  parseCreateCommitmentSeries,
  parsePayableCommitmentId,
} from '../../application/commitment-series';
import { parseSeriesChange } from '../../application/commitment-series-management';
import { parseCardLayout } from '../../application/card-layout';
import type { CardLayout } from '../../shared/card-layout';
import { parseStatementLayout } from '../../application/statement-layout';
import type { StatementLayout } from '../../shared/statement-layout';
import { parseSaveCategory, parseClassification } from '../../application/categories';
import { parseClassifyMerchant } from '../../application/merchant-classification';
import { parseSaveCategoryRule } from '../../application/category-rules';
import { parseCreateExpense } from '../../application/expenses';
import { parseExpenseEditId, parseEditExpense } from '../../application/expense-editing';
import { parseExpenseLifecycle } from '../../application/expense-deletion';
import type {
  DemoSnapshot,
  AccountCycleReference,
  FinancePreferences,
  StorageErrorCode,
  StorageResult,
} from '../../shared/storage-api';

const messages: Record<StorageErrorCode, string> = {
  'subscription-conflict':
    'A assinatura mudou. Cancele e abra a edição novamente para conferir os dados atuais.',
  'series-conflict':
    'A recorrência ou um pagamento mudou. Cancele e reabra para conferir os dados atuais.',
  'payment-conflict':
    'O compromisso ou uma despesa mudou. Cancele e abra o registro de pagamento novamente para conferir os dados atuais.',
  conflict:
    'O compromisso mudou desde a abertura da edição. Cancele e abra a edição novamente para revisar os dados atuais.',
  unavailable:
    'Não foi possível acessar o armazenamento local. Os arquivos existentes foram preservados.',
  incompatible: 'O armazenamento usa uma versão ou formato incompatível. Nenhum dado foi recriado.',
  corrupt:
    'Os dados locais não passaram na verificação. Nenhum arquivo foi apagado ou restaurado automaticamente.',
  'invalid-request': 'Solicitação de armazenamento inválida.',
  closed: 'O armazenamento não está disponível nesta execução.',
};

export class StorageFailure extends Error {
  constructor(readonly code: StorageErrorCode) {
    super(messages[code]);
  }
}

export function failure(error: unknown): StorageResult<never> {
  const code = error instanceof StorageFailure ? error.code : 'unavailable';
  return { ok: false, error: { code, message: messages[code] } };
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new StorageFailure('invalid-request');
  return value as Record<string, unknown>;
}

type PreferencesV2 = Omit<FinancePreferences, 'version' | 'cycleReferences'> & {
  readonly version: 2;
};

function parsePreferencesV2(value: unknown): PreferencesV2 {
  const data = record(value);
  if (
    Object.keys(data).sort().join(',') !== 'currencyMode,lastAccountId,periodMode,version' ||
    data['version'] !== 2 ||
    !['original', 'BRL', 'USD'].includes(data['currencyMode'] as string) ||
    !['calendar-month', 'salary-cycle', 'card-cycle'].includes(data['periodMode'] as string) ||
    !(
      data['lastAccountId'] === null ||
      (typeof data['lastAccountId'] === 'string' &&
        data['lastAccountId'].trim().length > 0 &&
        data['lastAccountId'].length <= 160)
    )
  )
    throw new StorageFailure('invalid-request');
  return {
    version: 2,
    currencyMode: data['currencyMode'] as FinancePreferences['currencyMode'],
    periodMode: data['periodMode'] as FinancePreferences['periodMode'],
    lastAccountId: data['lastAccountId'] as string | null,
  };
}

/** Usado somente pela migração local; o IPC não aceita formatos antigos. */
export function upgradePreferencesV1(value: unknown): PreferencesV2 {
  const data = record(value);
  if (
    Object.keys(data).sort().join(',') !== 'currencyMode,periodMode,version' ||
    data['version'] !== 1
  )
    throw new StorageFailure('corrupt');
  return parsePreferencesV2({ ...data, version: 2, lastAccountId: null });
}

export function upgradePreferencesV2(value: unknown): FinancePreferences {
  return { ...parsePreferencesV2(value), version: 3, cycleReferences: [] };
}

export function parsePreferences(value: unknown): FinancePreferences {
  const data = record(value);
  if (
    Object.keys(data).sort().join(',') !==
      'currencyMode,cycleReferences,lastAccountId,periodMode,version' ||
    data['version'] !== 3
  )
    throw new StorageFailure('invalid-request');
  const base = parsePreferencesV2({
    version: 2,
    currencyMode: data['currencyMode'],
    lastAccountId: data['lastAccountId'],
    periodMode: data['periodMode'],
  });
  if (!Array.isArray(data['cycleReferences']) || data['cycleReferences'].length > 1000)
    throw new StorageFailure('invalid-request');
  const seen = new Set<string>();
  const identifier = (id: unknown): id is string =>
    typeof id === 'string' && id.trim().length > 0 && id.length <= 160;
  const cycleReferences = data['cycleReferences'].map((value: unknown): AccountCycleReference => {
    const entry = record(value);
    if (
      Object.keys(entry).sort().join(',') !== 'accountId,referenceCardId,salaryDay,salaryFrom' ||
      !identifier(entry['accountId']) ||
      seen.has(entry['accountId']) ||
      !(entry['referenceCardId'] === null || identifier(entry['referenceCardId'])) ||
      !(
        entry['salaryDay'] === null ||
        (Number.isInteger(entry['salaryDay']) &&
          Number(entry['salaryDay']) >= 1 &&
          Number(entry['salaryDay']) <= 31)
      )
    )
      throw new StorageFailure('invalid-request');
    seen.add(entry['accountId']);
    let salaryFrom = null;
    try {
      if (entry['salaryDay'] === null) {
        if (entry['salaryFrom'] !== null) throw new Error();
      } else salaryFrom = civilDate(entry['salaryFrom'] as string);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    return {
      accountId: entry['accountId'],
      salaryDay: entry['salaryDay'] as number | null,
      salaryFrom,
      referenceCardId: entry['referenceCardId'] as string | null,
    };
  });
  return { ...base, version: 3, cycleReferences };
}

/** JSON escrito pela aplicação é canônico: recusar conversões silenciosas ao ler disco. */
export function parseStoredJson(raw: unknown): unknown {
  if (typeof raw !== 'string') throw new StorageFailure('corrupt');
  try {
    const value: unknown = JSON.parse(raw);
    if (JSON.stringify(value) !== raw) throw new Error('Representação não canônica.');
    return value;
  } catch {
    throw new StorageFailure('corrupt');
  }
}

export function validateSnapshot(value: unknown): DemoSnapshot {
  try {
    const data = record(value);
    if (
      ![1, 2, 3, 4, 5, 6, 7].includes(data['formatVersion'] as number) ||
      data['seedId'] !== 'demo-financas-v1' ||
      ![1, 2, 3, 4, 5, 6].includes(data['seedVersion'] as number) ||
      data['timezone'] !== 'America/Sao_Paulo'
    )
      throw new StorageFailure('incompatible');
    civilDate(data['asOf'] as string);
    if (!snapshotShape(value)) throw new StorageFailure('corrupt');
    const facts = record(data['facts']);
    const names = [
      'accounts',
      'movements',
      'cards',
      'purchases',
      'invoices',
      'invoiceItems',
      'salaries',
      'subscriptions',
      'coverage',
    ];
    if ([2, 3, 4, 5, 6, 7].includes(data['formatVersion'] as number)) names.push('cardRefunds');
    if ([3, 4, 5, 6, 7].includes(data['formatVersion'] as number)) names.push('commitments');
    if ([4, 5, 6, 7].includes(data['formatVersion'] as number)) names.push('commitmentSeries');
    if (Object.keys(facts).sort().join(',') !== names.sort().join(','))
      throw new StorageFailure('corrupt');
    for (const name of names) if (!Array.isArray(facts[name])) throw new StorageFailure('corrupt');
    const snapshot = value as DemoSnapshot;
    validateFacts(snapshot.facts);
    if ((snapshot.facts.cardRefunds ?? []).some((refund) => refund.on > snapshot.asOf))
      throw new StorageFailure('corrupt');
    if (
      (snapshot.facts.commitmentSeries ?? []).some((series) =>
        series.priorHistory.some(
          (record) =>
            record.dueOn > snapshot.asOf ||
            (record.paidOn !== null && record.paidOn > snapshot.asOf),
        ),
      )
    )
      throw new StorageFailure('corrupt');
    return snapshot;
  } catch (error) {
    if (error instanceof StorageFailure && error.code === 'incompatible') throw error;
    throw new StorageFailure('corrupt');
  }
}

export type StorageOperation =
  | 'edit-subscription'
  | 'create-subscription'
  | 'read-subscription-image'
  | 'read-subscription-catalogue'
  | 'read-subscription-cards-layout'
  | 'save-subscription-cards-layout'
  | 'read-commitment-series'
  | 'change-commitment-series'
  | 'create-commitment-series'
  | 'create-commitment'
  | 'read-commitment-edit'
  | 'edit-commitment'
  | 'read-commitment-payment'
  | 'register-commitment-payment'
  | 'read-commitment-payment-correction'
  | 'correct-commitment-payment'
  | 'read-commitment-cards-layout'
  | 'save-commitment-cards-layout'
  | 'read-commitment-preferences'
  | 'save-commitment-preferences'
  | 'read-invoice-cards-layout'
  | 'save-invoice-cards-layout'
  | 'read-expense-charts-layout'
  | 'save-expense-charts-layout'
  | 'read-expense-analysis-layout'
  | 'save-expense-analysis-layout'
  | 'read-expense-trash'
  | 'delete-expense'
  | 'recover-expense'
  | 'read-expense-edit'
  | 'edit-expense'
  | 'read-merchants'
  | 'create-expense'
  | 'read-category-rules'
  | 'save-category-rule'
  | 'read-categories'
  | 'save-category'
  | 'classify-movement'
  | 'classify-merchant'
  | 'read-demo'
  | 'read-preferences'
  | 'save-preferences'
  | 'restore-demo'
  | 'read-card-layout'
  | 'read-statement-layout'
  | 'save-statement-layout'
  | 'save-card-layout'
  | 'restore-card-layout'
  | 'close';

export function parseLayoutRequest(value: unknown): CardLayout {
  try {
    return parseCardLayout(value, 'finance-general');
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseSubscriptionCardsLayoutRequest(value: unknown): CardLayout {
  try {
    return parseCardLayout(value, 'finance-subscriptions');
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseExpenseAnalysisLayoutRequest(value: unknown): CardLayout {
  try {
    return parseCardLayout(value, 'finance-analysis');
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseInvoiceCardsLayoutRequest(value: unknown): CardLayout {
  try {
    return parseCardLayout(value, 'finance-invoices');
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentCardsLayoutRequest(value: unknown): CardLayout {
  try {
    return parseCardLayout(value, 'finance-commitments');
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentPreferencesRequest(value: unknown) {
  try {
    return parseCommitmentPreferences(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseExpenseChartsLayoutRequest(value: unknown): CardLayout {
  try {
    return parseCardLayout(value, 'finance-charts');
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCategoryRequest(value: unknown) {
  try {
    return parseSaveCategory(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseClassificationRequest(value: unknown) {
  try {
    return parseClassification(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseMerchantRequest(value: unknown) {
  try {
    return parseClassifyMerchant(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseRuleRequest(value: unknown) {
  try {
    return parseSaveCategoryRule(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseExpenseRequest(value: unknown) {
  try {
    return parseCreateExpense(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentRequest(value: unknown) {
  try {
    return parseCreateCommitment(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentSeriesRequest(value: unknown) {
  try {
    return parseCreateCommitmentSeries(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseSeriesChangeRequest(value: unknown) {
  try {
    return parseSeriesChange(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentPaymentRead(value: unknown) {
  try {
    return parsePayableCommitmentId(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentEditRead(value: unknown) {
  try {
    return parseCommitmentEditId(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentEditRequest(value: unknown) {
  try {
    return parseEditCommitment(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentPaymentRequest(value: unknown) {
  try {
    return parseCommitmentPayment(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseCommitmentPaymentCorrectionRequest(value: unknown) {
  try {
    return parseCommitmentPaymentCorrection(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseExpenseEditRead(value: unknown) {
  try {
    return parseExpenseEditId(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseExpenseLifecycleRequest(value: unknown) {
  try {
    return parseExpenseLifecycle(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseExpenseEditRequest(value: unknown) {
  try {
    return parseEditExpense(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export function parseStatementLayoutRequest(value: unknown): StatementLayout {
  try {
    return parseStatementLayout(value);
  } catch {
    throw new StorageFailure('invalid-request');
  }
}
export interface WorkerRequest {
  readonly id: number;
  readonly operation: StorageOperation;
  readonly payload?: unknown;
}
export interface WorkerResponse {
  readonly id: number;
  readonly result: StorageResult<unknown>;
}

export function validateRequest(value: unknown): WorkerRequest {
  const data = record(value);
  if (
    !Number.isSafeInteger(data['id']) ||
    (data['id'] as number) < 1 ||
    ![
      'read-commitment-series',
      'change-commitment-series',
      'create-commitment',
      'create-commitment-series',
      'read-commitment-edit',
      'edit-commitment',
      'read-commitment-payment',
      'register-commitment-payment',
      'read-commitment-payment-correction',
      'correct-commitment-payment',
      'read-invoice-cards-layout',
      'read-commitment-cards-layout',
      'read-subscription-catalogue',
      'edit-subscription',
      'create-subscription',
      'read-subscription-image',
      'read-subscription-cards-layout',
      'save-subscription-cards-layout',
      'save-commitment-cards-layout',
      'read-commitment-preferences',
      'save-commitment-preferences',
      'save-invoice-cards-layout',
      'read-expense-charts-layout',
      'save-expense-charts-layout',
      'read-expense-analysis-layout',
      'save-expense-analysis-layout',
      'read-expense-trash',
      'delete-expense',
      'recover-expense',
      'read-expense-edit',
      'edit-expense',
      'read-merchants',
      'create-expense',
      'read-category-rules',
      'save-category-rule',
      'read-categories',
      'save-category',
      'classify-movement',
      'classify-merchant',
      'read-demo',
      'read-preferences',
      'save-preferences',
      'restore-demo',
      'read-card-layout',
      'read-statement-layout',
      'save-statement-layout',
      'save-card-layout',
      'restore-card-layout',
      'close',
    ].includes(data['operation'] as string) ||
    Object.keys(data).some((key) => !['id', 'operation', 'payload'].includes(key))
  )
    throw new StorageFailure('invalid-request');
  if (data['operation'] === 'read-commitment-series') parseCommitmentEditRead(data['payload']);
  else if (data['operation'] === 'change-commitment-series')
    parseSeriesChangeRequest(data['payload']);
  else if (data['operation'] === 'create-commitment-series')
    parseCommitmentSeriesRequest(data['payload']);
  else if (data['operation'] === 'create-commitment') parseCommitmentRequest(data['payload']);
  else if (data['operation'] === 'read-commitment-edit') parseCommitmentEditRead(data['payload']);
  else if (data['operation'] === 'edit-commitment') parseCommitmentEditRequest(data['payload']);
  else if (data['operation'] === 'read-commitment-payment')
    parseCommitmentPaymentRead(data['payload']);
  else if (data['operation'] === 'read-commitment-payment-correction')
    parseCommitmentPaymentRead(data['payload']);
  else if (data['operation'] === 'correct-commitment-payment')
    parseCommitmentPaymentCorrectionRequest(data['payload']);
  else if (data['operation'] === 'register-commitment-payment')
    parseCommitmentPaymentRequest(data['payload']);
  else if (data['operation'] === 'delete-expense' || data['operation'] === 'recover-expense')
    parseExpenseLifecycleRequest(data['payload']);
  else if (data['operation'] === 'read-expense-edit') parseExpenseEditRead(data['payload']);
  else if (data['operation'] === 'edit-expense') parseExpenseEditRequest(data['payload']);
  else if (data['operation'] === 'create-expense') parseExpenseRequest(data['payload']);
  else if (data['operation'] === 'save-category-rule') parseRuleRequest(data['payload']);
  else if (data['operation'] === 'save-category') parseCategoryRequest(data['payload']);
  else if (data['operation'] === 'classify-movement') parseClassificationRequest(data['payload']);
  else if (data['operation'] === 'classify-merchant') parseMerchantRequest(data['payload']);
  else if (data['operation'] === 'save-preferences') parsePreferences(data['payload']);
  else if (data['operation'] === 'edit-subscription') parseEditSubscription(data['payload']);
  else if (data['operation'] === 'create-subscription') parseCreateSubscription(data['payload']);
  else if (data['operation'] === 'read-subscription-image') parseSubscriptionId(data['payload']);
  else if (data['operation'] === 'save-card-layout') parseLayoutRequest(data['payload']);
  else if (data['operation'] === 'save-commitment-cards-layout')
    parseCommitmentCardsLayoutRequest(data['payload']);
  else if (data['operation'] === 'save-subscription-cards-layout')
    parseSubscriptionCardsLayoutRequest(data['payload']);
  else if (data['operation'] === 'save-commitment-preferences')
    parseCommitmentPreferencesRequest(data['payload']);
  else if (data['operation'] === 'save-invoice-cards-layout')
    parseInvoiceCardsLayoutRequest(data['payload']);
  else if (data['operation'] === 'save-expense-charts-layout')
    parseExpenseChartsLayoutRequest(data['payload']);
  else if (data['operation'] === 'save-expense-analysis-layout')
    parseExpenseAnalysisLayoutRequest(data['payload']);
  else if (data['operation'] === 'save-statement-layout')
    parseStatementLayoutRequest(data['payload']);
  else if (data['operation'] === 'restore-card-layout') {
    if (data['payload'] !== 'restore-card-layout') throw new StorageFailure('invalid-request');
  } else if (data['operation'] === 'restore-demo') {
    if (data['payload'] !== 'restore-demo-data') throw new StorageFailure('invalid-request');
  } else if (data['payload'] !== undefined) throw new StorageFailure('invalid-request');
  return data as unknown as WorkerRequest;
}
