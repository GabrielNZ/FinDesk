import { Worker } from 'node:worker_threads';
import type {
  CommitmentPreferences,
  CreateCommitment,
  CommitmentCreated,
  CommitmentEditDraft,
  EditCommitment,
  CommitmentPaymentDraft,
  RegisterCommitmentPayment,
  CommitmentPaymentResult,
  CommitmentPaymentCorrectionDraft,
  CorrectCommitmentPayment,
  CreateCommitmentSeries,
  CommitmentSeriesDraft,
  CommitmentSeriesChanged,
  ChangeCommitmentSeries,
} from '../../shared/commitments';
import type {
  ExpenseLifecycleRequest,
  ExpenseLifecycleResult,
  ExpenseTrashState,
} from '../../shared/expenses';
import { join } from 'node:path';
import type {
  DemoSnapshot,
  FinancePreferences,
  StorageInfo,
  StorageResult,
} from '../../shared/storage-api';
import { failure, StorageFailure, type StorageOperation, type WorkerResponse } from './contracts';
import type { CardLayout } from '../../shared/card-layout';
import type { StatementLayout } from '../../shared/statement-layout';
import type { RuleCatalogue, SaveCategoryRule } from '../../shared/category-rules';
import type {
  CreateExpense,
  EditExpense,
  ExpenseCreated,
  ExpenseEditDraft,
  MerchantCatalogue,
} from '../../shared/expenses';
import type {
  CategoryState,
  SaveCategory,
  ClassifyMovement,
  ClassifyMerchant,
} from '../../shared/categories';

/** Canal interno para um único worker; sem SQL, eval ou caminho em mensagens. */
export class StorageClient {
  getCommitmentSeries(id: string): Promise<StorageResult<CommitmentSeriesDraft>> {
    return this.request('read-commitment-series', id);
  }
  changeCommitmentSeries(
    value: ChangeCommitmentSeries,
  ): Promise<StorageResult<CommitmentSeriesChanged>> {
    return this.request('change-commitment-series', value);
  }
  createCommitmentSeries(value: CreateCommitmentSeries): Promise<StorageResult<CommitmentCreated>> {
    return this.request('create-commitment-series', value);
  }
  getCommitmentPaymentCorrection(
    id: string,
  ): Promise<StorageResult<CommitmentPaymentCorrectionDraft>> {
    return this.request('read-commitment-payment-correction', id);
  }
  correctCommitmentPayment(
    value: CorrectCommitmentPayment,
  ): Promise<StorageResult<CommitmentPaymentResult>> {
    return this.request('correct-commitment-payment', value);
  }
  getCommitmentPayment(id: string): Promise<StorageResult<CommitmentPaymentDraft>> {
    return this.request('read-commitment-payment', id);
  }
  registerCommitmentPayment(
    value: RegisterCommitmentPayment,
  ): Promise<StorageResult<CommitmentPaymentResult>> {
    return this.request('register-commitment-payment', value);
  }
  getCommitmentEdit(id: string): Promise<StorageResult<CommitmentEditDraft>> {
    return this.request('read-commitment-edit', id);
  }
  editCommitment(value: EditCommitment): Promise<StorageResult<CommitmentCreated>> {
    return this.request('edit-commitment', value);
  }
  createCommitment(value: CreateCommitment): Promise<StorageResult<CommitmentCreated>> {
    return this.request('create-commitment', value);
  }
  getCommitmentCardsLayout(): Promise<StorageResult<CardLayout | null>> {
    return this.request('read-commitment-cards-layout');
  }
  getSubscriptionCatalogue(): Promise<
    StorageResult<import('../../shared/subscriptions').SubscriptionCatalogue>
  > {
    return this.request('read-subscription-catalogue');
  }
  editSubscription(
    value: import('../../shared/subscriptions').EditSubscription,
  ): Promise<StorageResult<import('../../shared/subscriptions').SubscriptionCreated>> {
    return this.request('edit-subscription', value);
  }
  createSubscription(
    value: import('../../shared/subscriptions').CreateSubscription,
  ): Promise<StorageResult<import('../../shared/subscriptions').SubscriptionCreated>> {
    return this.request('create-subscription', value);
  }
  getSubscriptionImage(id: string): Promise<StorageResult<string | null>> {
    return this.request('read-subscription-image', id);
  }
  getSubscriptionCardsLayout(): Promise<StorageResult<CardLayout | null>> {
    return this.request('read-subscription-cards-layout');
  }
  saveSubscriptionCardsLayout(value: CardLayout): Promise<StorageResult<CardLayout>> {
    return this.request('save-subscription-cards-layout', value);
  }
  saveCommitmentCardsLayout(value: CardLayout): Promise<StorageResult<CardLayout>> {
    return this.request('save-commitment-cards-layout', value);
  }
  getCommitmentPreferences(): Promise<StorageResult<CommitmentPreferences>> {
    return this.request('read-commitment-preferences');
  }
  saveCommitmentPreferences(
    value: CommitmentPreferences,
  ): Promise<StorageResult<CommitmentPreferences>> {
    return this.request('save-commitment-preferences', value);
  }
  getInvoiceCardsLayout(): Promise<StorageResult<CardLayout | null>> {
    return this.request('read-invoice-cards-layout');
  }
  saveInvoiceCardsLayout(value: CardLayout): Promise<StorageResult<CardLayout>> {
    return this.request('save-invoice-cards-layout', value);
  }
  getExpenseChartsLayout(): Promise<StorageResult<CardLayout | null>> {
    return this.request('read-expense-charts-layout');
  }
  saveExpenseChartsLayout(value: CardLayout): Promise<StorageResult<CardLayout>> {
    return this.request('save-expense-charts-layout', value);
  }
  getExpenseAnalysisLayout(): Promise<StorageResult<CardLayout | null>> {
    return this.request('read-expense-analysis-layout');
  }
  saveExpenseAnalysisLayout(value: CardLayout): Promise<StorageResult<CardLayout>> {
    return this.request('save-expense-analysis-layout', value);
  }
  readonly ready: Promise<StorageResult<StorageInfo>>;
  private worker: Worker;
  private resolveReady!: (value: StorageResult<StorageInfo>) => void;
  private startupTimer: ReturnType<typeof setTimeout>;
  private failed: StorageResult<never> | undefined;
  private closed = false;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (result: StorageResult<unknown>) => void; timer: ReturnType<typeof setTimeout> }
  >();

  constructor(directory: string) {
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
    this.worker = new Worker(join(__dirname, 'worker.js'), { workerData: { directory } });
    this.startupTimer = setTimeout(() => {
      this.fail(failure(new StorageFailure('unavailable')));
      void this.worker.terminate();
    }, 10_000);
    this.worker.on('message', (message: WorkerResponse) => {
      if (message.id === 0) {
        clearTimeout(this.startupTimer);
        if (!message.result.ok) this.failed = message.result;
        this.resolveReady(message.result as StorageResult<StorageInfo>);
      } else {
        const request = this.pending.get(message.id);
        if (request) {
          clearTimeout(request.timer);
          this.pending.delete(message.id);
          request.resolve(message.result);
        }
      }
    });
    this.worker.on('error', () => this.fail(failure(new StorageFailure('unavailable'))));
    this.worker.on('exit', () => {
      if (!this.closed && !this.failed) this.fail(failure(new StorageFailure('unavailable')));
    });
  }

  private fail(result: StorageResult<never>): void {
    if (!this.failed) this.failed = result;
    clearTimeout(this.startupTimer);
    this.resolveReady(this.failed);
    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.resolve(this.failed);
    }
    this.pending.clear();
  }

  private async request<T>(
    operation: StorageOperation,
    payload?: unknown,
  ): Promise<StorageResult<T>> {
    const ready = await this.ready;
    if (!ready.ok) return ready;
    if (this.failed) return this.failed;
    if (this.closed) return failure(new StorageFailure('closed'));
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.fail(failure(new StorageFailure('unavailable')));
        void this.worker.terminate();
      }, 10_000);
      this.pending.set(id, { timer, resolve: (value) => resolve(value as StorageResult<T>) });
      try {
        this.worker.postMessage({ id, operation, ...(payload === undefined ? {} : { payload }) });
      } catch (error) {
        this.fail(failure(error));
      }
    });
  }

  getDemo(): Promise<StorageResult<DemoSnapshot>> {
    return this.request('read-demo');
  }
  getMerchants(): Promise<StorageResult<MerchantCatalogue>> {
    return this.request('read-merchants');
  }
  getExpenseTrash(): Promise<StorageResult<ExpenseTrashState>> {
    return this.request('read-expense-trash');
  }
  deleteExpense(value: ExpenseLifecycleRequest): Promise<StorageResult<ExpenseLifecycleResult>> {
    return this.request('delete-expense', value);
  }
  recoverExpense(value: ExpenseLifecycleRequest): Promise<StorageResult<ExpenseLifecycleResult>> {
    return this.request('recover-expense', value);
  }
  getExpenseEdit(id: string): Promise<StorageResult<ExpenseEditDraft>> {
    return this.request('read-expense-edit', id);
  }
  editExpense(value: EditExpense): Promise<StorageResult<ExpenseCreated>> {
    return this.request('edit-expense', value);
  }
  createExpense(value: CreateExpense): Promise<StorageResult<ExpenseCreated>> {
    return this.request('create-expense', value);
  }
  getCategoryRules(): Promise<StorageResult<RuleCatalogue>> {
    return this.request('read-category-rules');
  }
  saveCategoryRule(value: SaveCategoryRule): Promise<StorageResult<RuleCatalogue>> {
    return this.request('save-category-rule', value);
  }
  getCategories(): Promise<StorageResult<CategoryState>> {
    return this.request('read-categories');
  }
  saveCategory(value: SaveCategory): Promise<StorageResult<CategoryState>> {
    return this.request('save-category', value);
  }
  classifyMovement(value: ClassifyMovement): Promise<StorageResult<CategoryState>> {
    return this.request('classify-movement', value);
  }
  classifyMerchant(value: ClassifyMerchant): Promise<StorageResult<CategoryState>> {
    return this.request('classify-merchant', value);
  }
  async getStatus(): Promise<StorageResult<StorageInfo>> {
    const result = await this.ready;
    return this.failed ?? (this.closed ? failure(new StorageFailure('closed')) : result);
  }
  getPreferences(): Promise<StorageResult<FinancePreferences>> {
    return this.request('read-preferences');
  }
  savePreferences(value: FinancePreferences): Promise<StorageResult<FinancePreferences>> {
    return this.request('save-preferences', value);
  }
  restoreDemoData(): Promise<StorageResult<DemoSnapshot>> {
    return this.request('restore-demo', 'restore-demo-data');
  }

  getCardLayout(): Promise<StorageResult<CardLayout | null>> {
    return this.request('read-card-layout');
  }
  getStatementLayout(): Promise<StorageResult<StatementLayout | null>> {
    return this.request('read-statement-layout');
  }
  saveStatementLayout(layout: StatementLayout): Promise<StorageResult<StatementLayout>> {
    return this.request('save-statement-layout', layout);
  }
  saveCardLayout(layout: CardLayout): Promise<StorageResult<CardLayout>> {
    return this.request('save-card-layout', layout);
  }
  restoreCardLayout(): Promise<StorageResult<CardLayout>> {
    return this.request('restore-card-layout', 'restore-card-layout');
  }

  async close(): Promise<void> {
    if (this.closed) return;
    try {
      await this.request('close');
    } finally {
      this.closed = true;
      await this.worker.terminate();
    }
  }
}
