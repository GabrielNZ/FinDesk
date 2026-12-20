import type { CivilDate } from '../domain/civil-date';
import type { CommitmentPreferences } from './commitments';
import type {
  CreateCommitment,
  CommitmentCreated,
  CommitmentEditDraft,
  EditCommitment,
  CommitmentPaymentDraft,
  CommitmentPaymentResult,
  RegisterCommitmentPayment,
  CommitmentPaymentCorrectionDraft,
  CorrectCommitmentPayment,
  CreateCommitmentSeries,
  CommitmentSeriesDraft,
  ChangeCommitmentSeries,
  CommitmentSeriesChanged,
} from './commitments';
import type { FinanceFacts } from '../domain/finance-facts';
import type { CardLayout } from './card-layout';
import type { StatementLayout } from './statement-layout';
import type { CategoryState, ClassifyMovement, ClassifyMerchant, SaveCategory } from './categories';
import type { RuleCatalogue, SaveCategoryRule } from './category-rules';
import type {
  ExpenseLifecycleRequest,
  ExpenseLifecycleResult,
  ExpenseTrashState,
} from './expenses';
import type {
  CreateExpense,
  EditExpense,
  ExpenseCreated,
  ExpenseEditDraft,
  MerchantCatalogue,
} from './expenses';

export interface DemoSnapshot {
  readonly formatVersion: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly seedId: 'demo-financas-v1';
  readonly seedVersion: 1 | 2 | 3 | 4 | 5 | 6;
  readonly asOf: CivilDate;
  readonly timezone: 'America/Sao_Paulo';
  readonly facts: FinanceFacts;
}

export interface AccountCycleReference {
  readonly accountId: string;
  readonly salaryDay: number | null;
  readonly salaryFrom: CivilDate | null;
  readonly referenceCardId: string | null;
}

export interface FinancePreferences {
  readonly version: 3;
  readonly cycleReferences: readonly AccountCycleReference[];
  readonly currencyMode: 'original' | 'BRL' | 'USD';
  readonly periodMode: 'calendar-month' | 'salary-cycle' | 'card-cycle';
  readonly lastAccountId: string | null;
}

export type StorageErrorCode =
  | 'unavailable'
  | 'incompatible'
  | 'corrupt'
  | 'invalid-request'
  | 'closed'
  | 'conflict'
  | 'subscription-conflict'
  | 'series-conflict'
  | 'payment-conflict';
export type StorageResult<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly error: { readonly code: StorageErrorCode; readonly message: string };
    };

export interface StorageInfo {
  readonly environment: 'demo';
  readonly schemaVersion: 14;
}

export interface StorageApi {
  editSubscription(
    value: import('./subscriptions').EditSubscription,
  ): Promise<StorageResult<import('./subscriptions').SubscriptionCreated>>;
  createSubscription(
    value: import('./subscriptions').CreateSubscription,
  ): Promise<StorageResult<import('./subscriptions').SubscriptionCreated>>;
  getSubscriptionImage(id: string): Promise<StorageResult<string | null>>;
  getSubscriptionCatalogue(): Promise<
    StorageResult<import('./subscriptions').SubscriptionCatalogue>
  >;
  getSubscriptionCardsLayout(): Promise<StorageResult<CardLayout | null>>;
  saveSubscriptionCardsLayout(value: CardLayout): Promise<StorageResult<CardLayout>>;
  getCommitmentSeries(id: string): Promise<StorageResult<CommitmentSeriesDraft>>;
  changeCommitmentSeries(
    value: ChangeCommitmentSeries,
  ): Promise<StorageResult<CommitmentSeriesChanged>>;
  createCommitmentSeries(value: CreateCommitmentSeries): Promise<StorageResult<CommitmentCreated>>;
  createCommitment(value: CreateCommitment): Promise<StorageResult<CommitmentCreated>>;
  getCommitmentEdit(id: string): Promise<StorageResult<CommitmentEditDraft>>;
  editCommitment(value: EditCommitment): Promise<StorageResult<CommitmentCreated>>;
  getCommitmentPayment(id: string): Promise<StorageResult<CommitmentPaymentDraft>>;
  getCommitmentPaymentCorrection(
    id: string,
  ): Promise<StorageResult<CommitmentPaymentCorrectionDraft>>;
  correctCommitmentPayment(
    value: CorrectCommitmentPayment,
  ): Promise<StorageResult<CommitmentPaymentResult>>;
  registerCommitmentPayment(
    value: RegisterCommitmentPayment,
  ): Promise<StorageResult<CommitmentPaymentResult>>;
  getCommitmentCardsLayout(): Promise<StorageResult<CardLayout | null>>;
  saveCommitmentCardsLayout(value: CardLayout): Promise<StorageResult<CardLayout>>;
  getCommitmentPreferences(): Promise<StorageResult<CommitmentPreferences>>;
  saveCommitmentPreferences(
    value: CommitmentPreferences,
  ): Promise<StorageResult<CommitmentPreferences>>;
  getInvoiceCardsLayout(): Promise<StorageResult<CardLayout | null>>;
  saveInvoiceCardsLayout(value: CardLayout): Promise<StorageResult<CardLayout>>;
  getExpenseChartsLayout(): Promise<StorageResult<CardLayout | null>>;
  saveExpenseChartsLayout(value: CardLayout): Promise<StorageResult<CardLayout>>;
  getExpenseAnalysisLayout(): Promise<StorageResult<CardLayout | null>>;
  saveExpenseAnalysisLayout(value: CardLayout): Promise<StorageResult<CardLayout>>;
  getExpenseTrash(): Promise<StorageResult<ExpenseTrashState>>;
  deleteExpense(value: ExpenseLifecycleRequest): Promise<StorageResult<ExpenseLifecycleResult>>;
  recoverExpense(value: ExpenseLifecycleRequest): Promise<StorageResult<ExpenseLifecycleResult>>;
  getExpenseEdit(movementId: string): Promise<StorageResult<ExpenseEditDraft>>;
  editExpense(value: EditExpense): Promise<StorageResult<ExpenseCreated>>;
  getMerchants(): Promise<StorageResult<MerchantCatalogue>>;
  createExpense(value: CreateExpense): Promise<StorageResult<ExpenseCreated>>;
  getCategoryRules(): Promise<StorageResult<RuleCatalogue>>;
  saveCategoryRule(value: SaveCategoryRule): Promise<StorageResult<RuleCatalogue>>;
  getCategories(): Promise<StorageResult<CategoryState>>;
  saveCategory(value: SaveCategory): Promise<StorageResult<CategoryState>>;
  classifyMovement(value: ClassifyMovement): Promise<StorageResult<CategoryState>>;
  classifyMerchant(value: ClassifyMerchant): Promise<StorageResult<CategoryState>>;
  getStatus(): Promise<StorageResult<StorageInfo>>;
  getDemo(): Promise<StorageResult<DemoSnapshot>>;
  getPreferences(): Promise<StorageResult<FinancePreferences>>;
  savePreferences(value: FinancePreferences): Promise<StorageResult<FinancePreferences>>;
  restoreDemoData(confirmation: 'restore-demo-data'): Promise<StorageResult<DemoSnapshot>>;
  getCardLayout(): Promise<StorageResult<CardLayout | null>>;
  getStatementLayout(): Promise<StorageResult<StatementLayout | null>>;
  saveStatementLayout(layout: StatementLayout): Promise<StorageResult<StatementLayout>>;
  saveCardLayout(layout: CardLayout): Promise<StorageResult<CardLayout>>;
  restoreCardLayout(confirmation: 'restore-card-layout'): Promise<StorageResult<CardLayout>>;
}

export const STORAGE_CHANNELS = {
  editSubscription: 'findesk:subscription-edit',
  createSubscription: 'findesk:subscription-create',
  readSubscriptionImage: 'findesk:subscription-image-read',
  readSubscriptionCatalogue: 'findesk:subscription-catalogue-read',
  readSubscriptionCardsLayout: 'findesk:subscription-cards-layout-read',
  saveSubscriptionCardsLayout: 'findesk:subscription-cards-layout-save',
  getCommitmentSeries: 'findesk:commitment-series-read',
  changeCommitmentSeries: 'findesk:commitment-series-change',
  createCommitmentSeries: 'findesk:commitment-series-create',
  createCommitment: 'findesk:commitment-create',
  getCommitmentEdit: 'findesk:commitment-edit-read',
  editCommitment: 'findesk:commitment-edit',
  getCommitmentPayment: 'findesk:commitment-payment-read',
  registerCommitmentPayment: 'findesk:commitment-payment-register',
  getCommitmentPaymentCorrection: 'findesk:commitment-payment-correction-read',
  correctCommitmentPayment: 'findesk:commitment-payment-correct',
  readCommitmentCardsLayout: 'findesk:commitment-cards-layout-read',
  saveCommitmentCardsLayout: 'findesk:commitment-cards-layout-save',
  readCommitmentPreferences: 'findesk:commitment-preferences-read',
  saveCommitmentPreferences: 'findesk:commitment-preferences-save',
  readInvoiceCardsLayout: 'findesk:invoice-cards-layout-read',
  saveInvoiceCardsLayout: 'findesk:invoice-cards-layout-save',
  readExpenseChartsLayout: 'findesk:expense-charts-layout-read',
  saveExpenseChartsLayout: 'findesk:expense-charts-layout-save',
  readExpenseAnalysisLayout: 'findesk:expense-analysis-layout-read',
  saveExpenseAnalysisLayout: 'findesk:expense-analysis-layout-save',
  readExpenseTrash: 'findesk:expense-trash-read',
  deleteExpense: 'findesk:expense-delete',
  recoverExpense: 'findesk:expense-recover',
  readExpenseEdit: 'findesk:expense-edit-read',
  editExpense: 'findesk:expense-edit',
  readMerchants: 'findesk:merchants-read',
  createExpense: 'findesk:expense-create',
  readCategoryRules: 'findesk:category-rules-read',
  saveCategoryRule: 'findesk:category-rule-save',
  readCategories: 'findesk:categories-read',
  saveCategory: 'findesk:category-save',
  classifyMovement: 'findesk:movement-classify',
  classifyMerchant: 'findesk:merchant-classify',
  status: 'findesk:storage-status',
  readDemo: 'findesk:demo-read',
  readPreferences: 'findesk:preferences-read',
  savePreferences: 'findesk:preferences-save',
  restoreDemo: 'findesk:demo-restore',
  readCardLayout: 'findesk:card-layout-read',
  readStatementLayout: 'findesk:statement-layout-read',
  saveStatementLayout: 'findesk:statement-layout-save',
  saveCardLayout: 'findesk:card-layout-save',
  restoreCardLayout: 'findesk:card-layout-restore',
} as const;
