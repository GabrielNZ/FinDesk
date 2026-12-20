import { DatabaseSync } from 'node:sqlite';
import {
  parseCreateSubscription,
  parseEditSubscription,
  planSubscriptionEdit,
  parseSubscriptionId,
  planSubscription,
} from '../../application/subscription-creation';
import { subscriptionPng } from './subscription-image';
import type { SubscriptionCreated } from '../../shared/subscriptions';
import { initialSubscriptions } from '../../fixtures/financas/subscriptions';
import { parseSubscriptionCatalogue } from '../../application/subscriptions';
import type { SubscriptionCatalogue } from '../../shared/subscriptions';
import { createHash, randomUUID } from 'node:crypto';
import {
  initialCategories,
  parseCategoryState,
  saveCategory,
  classifyMovement,
} from '../../application/categories';
import type { CategoryState } from '../../shared/categories';
import {
  parseCategoryRequest,
  parseClassificationRequest,
  parseMerchantRequest,
} from './contracts';
import { classifyMerchant } from '../../application/merchant-classification';
import {
  initialCategoryRules,
  parseCategoryRuleState,
  recordRuleArrivals,
  ruleCatalogue,
  saveCategoryRule,
  validateRuleCategories,
} from '../../application/category-rules';
import type { CategoryRuleState, RuleCatalogue } from '../../shared/category-rules';
import {
  initialMerchants,
  parseMerchantCatalogue,
  parseCreateExpense,
  planExpense,
} from '../../application/expenses';
import type {
  ExpenseCreated,
  ExpenseEditDraft,
  ExpenseTrashState,
  ExpenseLifecycleResult,
  DeletedExpense,
  MerchantCatalogue,
} from '../../shared/expenses';
import type { CashMovement } from '../../domain/finance-facts';
import {
  parseExpenseLifecycle,
  planExpenseDeletion,
  planExpenseRecovery,
} from '../../application/expense-deletion';
import {
  editableExpense,
  parseExpenseEditId,
  parseEditExpense,
  planExpenseEdit,
} from '../../application/expense-editing';
import { categorizedMovements } from '../../application/categories';
import { parseRuleRequest } from './contracts';
import { mkdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createDemoScenario } from '../../fixtures/financas/demo';
import { withSeptemberHistory } from '../../fixtures/financas/comparison-history';
import { withSecondCard } from '../../fixtures/financas/card-wallet';
import { withCardRefund } from '../../fixtures/financas/card-refund';
import { withCommitments } from '../../fixtures/financas/commitments';
import { withCommitmentDetails } from '../../fixtures/financas/commitment-details';
import {
  DEFAULT_COMMITMENT_PREFERENCES,
  parseCommitmentPreferences,
} from '../../application/commitment-preferences';
import type { CommitmentPreferences } from '../../shared/commitments';
import type { CommitmentCreated, CommitmentEditDraft } from '../../shared/commitments';
import {
  editableCommitment,
  parseCommitmentEditId,
  parseEditCommitment,
  planCommitmentEdit,
} from '../../application/commitment-editing';
import { parseCreateCommitment, planCommitment } from '../../application/commitment-creation';
import {
  managedSeries,
  parseSeriesChange,
  planSeriesChange,
} from '../../application/commitment-series-management';
import type { CommitmentSeriesDraft, CommitmentSeriesChanged } from '../../shared/commitments';
import {
  parseCreateCommitmentSeries,
  parsePayableCommitmentId,
  payableCommitment,
  payableSnapshot,
  planCommitmentSeries,
} from '../../application/commitment-series';
import {
  commitmentPaymentCandidates,
  parseCommitmentPayment,
  planCommitmentPayment,
} from '../../application/commitment-payment';
import type { CommitmentPaymentResult, CommitmentPaymentDraft } from '../../shared/commitments';
import type { CommitmentPaymentCorrectionDraft } from '../../shared/commitments';
import {
  correctableCommitmentPayment,
  commitmentPaymentCorrectionCandidates,
  parseCommitmentPaymentCorrection,
  planCommitmentPaymentCorrection,
} from '../../application/commitment-payment-correction';
import type { DemoSnapshot, FinancePreferences, StorageInfo } from '../../shared/storage-api';
import { parsePreferences, parseStoredJson, StorageFailure, validateSnapshot } from './contracts';
import { DEMO_MIGRATIONS, migrate, PREFERENCE_MIGRATIONS } from './migrations';
import { defaultCardLayout, parseCardLayout } from '../../application/card-layout';
import type { CardLayout } from '../../shared/card-layout';
import { parseStatementLayout } from '../../application/statement-layout';
import type { StatementLayout } from '../../shared/statement-layout';

export const DEFAULT_PREFERENCES: FinancePreferences = Object.freeze({
  version: 3,
  cycleReferences: [],
  currencyMode: 'original',
  periodMode: 'calendar-month',
  lastAccountId: null,
});

function freshDemo(): DemoSnapshot {
  const scenario = createDemoScenario();
  return {
    formatVersion: 1,
    seedId: 'demo-financas-v1',
    seedVersion: 1,
    asOf: scenario.clock.today(),
    timezone: scenario.timezone,
    facts: scenario.facts,
  };
}

function transaction<T>(database: DatabaseSync, operation: () => T): T {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

/** Backend interno; nunca recebe caminho, SQL ou fatos arbitrários do renderer. */
export class DemoStore {
  private demo: DatabaseSync | undefined;
  private preferences: DatabaseSync | undefined;
  getCommitmentSeries(value: unknown): CommitmentSeriesDraft {
    let id;
    try {
      id = parseCommitmentEditId(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    return transaction(this.requireOpen()[0], () => this.seriesDraft(id));
  }
  private seriesDraft(id: string): CommitmentSeriesDraft {
    const snapshot = this.readDemo();
    let series;
    try {
      series = managedSeries(snapshot, id);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const occurrences = snapshot.facts.commitments!.filter((item) => item.seriesId === id);
    const changes = this.requireOpen()[0]
      .prepare('SELECT count(*) AS revision FROM commitment_series_changes WHERE series_id = ?')
      .get(id)!['revision'];
    const token = createHash('sha256')
      .update(
        JSON.stringify([
          series,
          snapshot.asOf,
          changes,
          this.readCategories(),
          occurrences.map((item) => [item, this.commitmentPaymentRevision(item.id)]),
        ]),
      )
      .digest('hex');
    return { seriesId: id, snapshot, token };
  }
  changeCommitmentSeries(value: unknown): CommitmentSeriesChanged {
    let input;
    try {
      input = parseSeriesChange(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const [demo] = this.requireOpen(),
      payload = JSON.stringify(input);
    return transaction(demo, () => {
      const prior = demo
        .prepare('SELECT series_id, payload FROM commitment_series_changes WHERE request_id = ?')
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload || prior['series_id'] !== input.seriesId)
          throw new StorageFailure('invalid-request');
        return { ...this.seriesDraft(input.seriesId), replayed: true };
      }
      const current = this.seriesDraft(input.seriesId);
      if (current.token !== input.expectedToken) throw new StorageFailure('series-conflict');
      let next;
      try {
        next = planSeriesChange(current.snapshot, this.readCategories(), input);
      } catch {
        throw new StorageFailure('invalid-request');
      }
      validateSnapshot(next);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(next)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      demo
        .prepare('INSERT INTO commitment_series_changes VALUES (?, ?, ?)')
        .run(input.requestId, input.seriesId, payload);
      return { ...this.seriesDraft(input.seriesId), replayed: false };
    });
  }
  createCommitmentSeries(value: unknown): CommitmentCreated {
    let input;
    try {
      input = parseCreateCommitmentSeries(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const [demo] = this.requireOpen(),
      payload = JSON.stringify(input);
    return transaction(demo, () => {
      const snapshot = this.readDemo();
      const prior = demo
        .prepare('SELECT payload, series_id FROM commitment_series_requests WHERE request_id = ?')
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload) throw new StorageFailure('invalid-request');
        const series = snapshot.facts.commitmentSeries?.find(
          (item) => item.id === prior['series_id'],
        );
        if (!series?.schedule) throw new StorageFailure('corrupt');
        return { commitmentId: `recurring:${series.id}:${series.schedule.firstOn}`, snapshot };
      }
      let result;
      const id = randomUUID();
      try {
        result = planCommitmentSeries(snapshot, this.readCategories(), input, id);
      } catch {
        throw new StorageFailure('invalid-request');
      }
      validateSnapshot(result.snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(result.snapshot)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      demo
        .prepare('INSERT INTO commitment_series_requests VALUES (?, ?, ?)')
        .run(input.requestId, id, payload);
      return result;
    });
  }

  createCommitment(value: unknown): CommitmentCreated {
    let input;
    try {
      input = parseCreateCommitment(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const [demo] = this.requireOpen();
    return transaction(demo, () => {
      const snapshot = this.readDemo();
      const payload = JSON.stringify(input);
      const prior = demo
        .prepare('SELECT payload, commitment_id FROM commitment_requests WHERE request_id = ?')
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload) throw new StorageFailure('invalid-request');
        const commitmentId = prior['commitment_id'] as string;
        if (!snapshot.facts.commitments?.some((item) => item.id === commitmentId))
          throw new StorageFailure('corrupt');
        return { commitmentId, snapshot };
      }
      let result;
      try {
        result = planCommitment(snapshot, this.readCategories(), input, randomUUID());
      } catch {
        throw new StorageFailure('invalid-request');
      }
      demo
        .prepare('INSERT INTO commitment_requests VALUES (?, ?, ?)')
        .run(input.requestId, result.commitmentId, payload);
      if (result.snapshot === snapshot) return result;
      validateSnapshot(result.snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(result.snapshot)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      return result;
    });
  }

  private commitmentEditDraft(id: string, correcting = false, paying = false): CommitmentEditDraft {
    const stored = this.readDemo();
    let snapshot;
    try {
      snapshot = paying ? payableSnapshot(stored, id) : stored;
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const item = snapshot.facts.commitments?.find((row) => row.id === id);
    if (
      !item ||
      !(correcting
        ? correctableCommitmentPayment(item, snapshot)
        : paying
          ? payableCommitment(snapshot, item)
          : editableCommitment(item))
    )
      throw new StorageFailure('invalid-request');
    const revision = this.commitmentRevision(id);
    return {
      commitmentId: id,
      snapshot,
      token: createHash('sha256')
        .update(
          JSON.stringify([
            item,
            revision,
            this.commitmentPaymentRevision(id),
            snapshot.facts.commitmentSeries?.find((series) => series.id === item.seriesId) ?? null,
          ]),
        )
        .digest('hex'),
    };
  }
  private commitmentRevision(id: string): number {
    const revision = this.requireOpen()[0]
      .prepare(
        'SELECT coalesce(max(revision), 0) AS revision FROM commitment_edits WHERE commitment_id = ?',
      )
      .get(id)?.['revision'];
    if (!Number.isSafeInteger(revision) || (revision as number) < 0)
      throw new StorageFailure('corrupt');
    return revision as number;
  }
  getCommitmentEdit(value: unknown): CommitmentEditDraft {
    let id;
    try {
      id = parseCommitmentEditId(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    return transaction(this.requireOpen()[0], () => this.commitmentEditDraft(id));
  }
  editCommitment(value: unknown): CommitmentCreated {
    let input;
    try {
      input = parseEditCommitment(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const [demo] = this.requireOpen();
    const payload = JSON.stringify(input);
    return transaction(demo, () => {
      const prior = demo
        .prepare('SELECT payload, commitment_id FROM commitment_edits WHERE request_id = ?')
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload || prior['commitment_id'] !== input.commitmentId)
          throw new StorageFailure('invalid-request');
        const snapshot = this.readDemo();
        if (!snapshot.facts.commitments?.some((item) => item.id === input.commitmentId))
          throw new StorageFailure('corrupt');
        return { commitmentId: input.commitmentId, snapshot };
      }
      const current = this.commitmentEditDraft(input.commitmentId);
      if (current.token !== input.expectedToken) throw new StorageFailure('conflict');
      let snapshot;
      try {
        snapshot = planCommitmentEdit(current.snapshot, this.readCategories(), input);
      } catch {
        throw new StorageFailure('invalid-request');
      }
      // Cadastros F10b anteriores à migração ainda não têm recibo separado.
      const original = current.snapshot.facts.commitments!.find(
        (item) => item.id === input.commitmentId,
      )!;
      if (
        !demo
          .prepare('SELECT request_id FROM commitment_requests WHERE commitment_id = ?')
          .get(original.id)
      ) {
        const creation = parseCreateCommitment({
          requestId: original.origin.externalId,
          accountId: original.accountId,
          dueOn: original.dueOn,
          amountMinor: original.amount!.minorUnits,
          name: original.name,
          destination: original.destination ?? null,
          categoryId: original.categoryId ?? null,
        });
        demo
          .prepare('INSERT INTO commitment_requests VALUES (?, ?, ?)')
          .run(creation.requestId, original.id, JSON.stringify(creation));
      }
      validateSnapshot(snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(snapshot)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      const revision = this.commitmentRevision(input.commitmentId) + 1;
      if (!Number.isSafeInteger(revision)) throw new StorageFailure('corrupt');
      demo
        .prepare('INSERT INTO commitment_edits VALUES (?, ?, ?, ?)')
        .run(input.requestId, input.commitmentId, payload, revision);
      return { commitmentId: input.commitmentId, snapshot };
    });
  }

  private commitmentPaymentDraft(id: string, correcting = false): CommitmentPaymentDraft {
    const draft = this.commitmentEditDraft(id, correcting, true);
    const categories = this.readCategories(),
      rules = this.getCategoryRules(),
      merchants = this.getMerchants();
    const candidates = correcting
      ? commitmentPaymentCorrectionCandidates(draft.snapshot, id)
      : commitmentPaymentCandidates(draft.snapshot, id);
    const item = draft.snapshot.facts.commitments!.find((row) => row.id === id)!;
    const account = draft.snapshot.facts.accounts.find((row) => row.id === item.accountId)!;
    const token = createHash('sha256')
      .update(
        JSON.stringify([
          draft.token,
          draft.snapshot.asOf,
          account,
          categories.categories,
          correcting
            ? this.expenseToken(
                draft.snapshot.facts.movements.find(
                  (movement) => movement.id === item.paymentMovementId,
                )!,
                categories,
                rules,
                draft.snapshot.facts.commitments,
              )
            : null,
          candidates.map((movement) =>
            this.expenseToken(movement, categories, rules, draft.snapshot.facts.commitments),
          ),
        ]),
      )
      .digest('hex');
    return {
      ...draft,
      token,
      candidateIds: candidates.map((movement) => movement.id),
      categories,
      rules,
      merchants,
    };
  }
  getCommitmentPayment(value: unknown): CommitmentPaymentDraft {
    let id;
    try {
      id = parsePayableCommitmentId(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    return transaction(this.requireOpen()[0], () => this.commitmentPaymentDraft(id));
  }
  private commitmentPaymentResult(commitmentId: string, replayed = false): CommitmentPaymentResult {
    const snapshot = this.readDemo();
    const item = snapshot.facts.commitments?.find((row) => row.id === commitmentId);
    if (!item) throw new StorageFailure('corrupt');
    return {
      commitmentId,
      movementId: item.paymentMovementId,
      replayed,
      snapshot,
      categories: this.readCategories(),
      rules: this.getCategoryRules(),
      merchants: this.getMerchants(),
    };
  }
  registerCommitmentPayment(value: unknown): CommitmentPaymentResult {
    let input;
    try {
      input = parseCommitmentPayment(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const payload = JSON.stringify(input),
      [demo] = this.requireOpen();
    return transaction(demo, () => {
      const prior = demo
        .prepare(
          'SELECT payload, commitment_id, movement_id FROM commitment_payments WHERE request_id = ?',
        )
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload || prior['commitment_id'] !== input.commitmentId)
          throw new StorageFailure('invalid-request');
        return this.commitmentPaymentResult(input.commitmentId, true);
      }
      let current;
      try {
        current = this.commitmentPaymentDraft(input.commitmentId);
      } catch (error) {
        if (error instanceof StorageFailure && error.code === 'invalid-request')
          throw new StorageFailure('payment-conflict');
        throw error;
      }
      if (current.token !== input.expectedToken) throw new StorageFailure('payment-conflict');
      const paymentRules = this.readRuleState();
      let next;
      try {
        next = planCommitmentPayment(
          current.snapshot,
          current.categories,
          current.merchants,
          input,
          randomUUID(),
          randomUUID(),
        );
      } catch {
        throw new StorageFailure('invalid-request');
      }
      validateSnapshot(next.snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(next.snapshot)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      if (next.expenseRequest) {
        if (
          Number(
            demo
              .prepare('UPDATE category_state SET payload = ? WHERE singleton = 1')
              .run(JSON.stringify(next.categories)).changes,
          ) !== 1
        )
          throw new StorageFailure('corrupt');
        this.writeRuleState(recordRuleArrivals(paymentRules, next.snapshot.facts.movements));
        demo
          .prepare('INSERT INTO expense_requests VALUES (?, ?, ?)')
          .run(next.expenseRequest.requestId, JSON.stringify(next.expenseRequest), next.movementId);
      }
      demo
        .prepare('INSERT INTO commitment_payments VALUES (?, ?, ?, ?)')
        .run(input.requestId, input.commitmentId, next.movementId, payload);
      return this.commitmentPaymentResult(input.commitmentId);
    });
  }

  private commitmentPaymentRevision(id: string): number {
    const value = this.requireOpen()[0]
      .prepare(
        `SELECT
      (SELECT count(*) FROM commitment_payments WHERE commitment_id = ?) +
      (SELECT count(*) FROM commitment_payment_changes WHERE commitment_id = ?) AS revision`,
      )
      .get(id, id)?.['revision'];
    if (!Number.isSafeInteger(value) || (value as number) < 0) throw new StorageFailure('corrupt');
    return value as number;
  }
  private expensePaymentRevision(id: string): number {
    const value = this.requireOpen()[0]
      .prepare(
        `SELECT
      (SELECT count(*) FROM commitment_payments WHERE movement_id = ?) +
      (SELECT count(*) FROM commitment_payment_changes WHERE previous_movement_id = ? OR next_movement_id = ?) AS revision`,
      )
      .get(id, id, id)?.['revision'];
    if (!Number.isSafeInteger(value) || (value as number) < 0) throw new StorageFailure('corrupt');
    return value as number;
  }
  getCommitmentPaymentCorrection(value: unknown): CommitmentPaymentCorrectionDraft {
    let id;
    try {
      id = parsePayableCommitmentId(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    return transaction(this.requireOpen()[0], () => {
      const draft = this.commitmentPaymentDraft(id, true);
      return {
        ...draft,
        currentMovementId: draft.snapshot.facts.commitments!.find((item) => item.id === id)!
          .paymentMovementId!,
      };
    });
  }
  correctCommitmentPayment(value: unknown): CommitmentPaymentResult {
    let input;
    try {
      input = parseCommitmentPaymentCorrection(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const payload = JSON.stringify(input),
      [demo] = this.requireOpen();
    return transaction(demo, () => {
      const prior = demo
        .prepare(
          'SELECT payload, commitment_id FROM commitment_payment_changes WHERE request_id = ?',
        )
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload || prior['commitment_id'] !== input.commitmentId)
          throw new StorageFailure('invalid-request');
        return this.commitmentPaymentResult(input.commitmentId, true);
      }
      let current;
      try {
        current = this.commitmentPaymentDraft(input.commitmentId, true);
      } catch (error) {
        if (error instanceof StorageFailure && error.code === 'invalid-request')
          throw new StorageFailure('payment-conflict');
        throw error;
      }
      if (current.token !== input.expectedToken) throw new StorageFailure('payment-conflict');
      let next;
      try {
        next = planCommitmentPaymentCorrection(current.snapshot, input);
      } catch {
        throw new StorageFailure('invalid-request');
      }
      validateSnapshot(next.snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(next.snapshot)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      demo
        .prepare('INSERT INTO commitment_payment_changes VALUES (?, ?, ?, ?, ?)')
        .run(
          input.requestId,
          input.commitmentId,
          next.previousMovementId,
          next.movementId,
          payload,
        );
      return this.commitmentPaymentResult(input.commitmentId);
    });
  }

  constructor(directory: string) {
    if (!isAbsolute(directory)) throw new StorageFailure('unavailable');
    try {
      mkdirSync(directory, { recursive: true });
      this.demo = new DatabaseSync(join(directory, 'demo.sqlite'), {
        allowExtension: false,
        enableForeignKeyConstraints: true,
        timeout: 3000,
      });
      this.preferences = new DatabaseSync(join(directory, 'preferences.sqlite'), {
        allowExtension: false,
        enableForeignKeyConstraints: true,
        timeout: 3000,
      });
      migrate(this.demo, 'demo', DEMO_MIGRATIONS);
      migrate(this.preferences, 'preferences', PREFERENCE_MIGRATIONS);
      transaction(this.demo, () => {
        const row = this.demo!.prepare('SELECT payload FROM demo_state WHERE singleton = 1').get();
        const initialized = this.demo!.prepare('SELECT initialized FROM storage_identity').get()?.[
          'initialized'
        ];
        if (initialized === 0 && !row) {
          this.demo!.prepare('INSERT INTO demo_state VALUES (1, ?)').run(
            JSON.stringify(freshDemo()),
          );
          this.demo!.exec('UPDATE storage_identity SET initialized = 1');
        } else if (initialized === 1 && row) validateSnapshot(parseStoredJson(row['payload']));
        else throw new StorageFailure('corrupt');
        let previous = this.readDemo();
        if (previous.seedVersion === 1) {
          let next;
          try {
            next = validateSnapshot(withSeptemberHistory(previous));
          } catch {
            throw new StorageFailure('corrupt');
          }
          const rules = recordRuleArrivals(this.readRuleState(), next.facts.movements);
          this.demo!.prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1').run(
            JSON.stringify(next),
          );
          this.writeRuleState(rules);
          previous = next;
        }
        if (previous.seedVersion === 2) {
          let next;
          try {
            next = validateSnapshot(withSecondCard(previous));
          } catch {
            throw new StorageFailure('corrupt');
          }
          this.demo!.prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1').run(
            JSON.stringify(next),
          );
          previous = next;
        }
        if (previous.seedVersion === 3) {
          let next;
          try {
            next = validateSnapshot(withCardRefund(previous));
          } catch {
            throw new StorageFailure('corrupt');
          }
          this.demo!.prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1').run(
            JSON.stringify(next),
          );
          previous = next;
        }
        if (previous.seedVersion === 4) {
          let next;
          try {
            next = validateSnapshot(withCommitments(previous));
          } catch {
            throw new StorageFailure('corrupt');
          }
          this.demo!.prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1').run(
            JSON.stringify(next),
          );
          previous = next;
        }
        if (previous.seedVersion === 5) {
          let next;
          try {
            next = validateSnapshot(withCommitmentDetails(previous));
          } catch {
            throw new StorageFailure('corrupt');
          }
          this.demo!.prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1').run(
            JSON.stringify(next),
          );
        }
      });
      transaction(this.preferences, () => {
        const row = this.preferences!.prepare(
          "SELECT payload FROM preferences WHERE key = 'finance.v3'",
        ).get();
        const initialized = this.preferences!.prepare(
          'SELECT initialized FROM storage_identity',
        ).get()?.['initialized'];
        if (initialized === 0 && !row) {
          this.preferences!.prepare('INSERT INTO preferences VALUES (?, ?)').run(
            'finance.v3',
            JSON.stringify(DEFAULT_PREFERENCES),
          );
          this.preferences!.exec('UPDATE storage_identity SET initialized = 1');
        } else if (initialized === 1 && row) this.readPreferences();
        else throw new StorageFailure('corrupt');
      });
      this.readCategories();
      this.readRuleState();
      this.getMerchants();
      this.getExpenseTrash();
    } catch (error) {
      this.close();
      throw error;
    }
  }

  info(): StorageInfo {
    this.requireOpen();
    return { environment: 'demo', schemaVersion: 14 };
  }

  private requireOpen(): [DatabaseSync, DatabaseSync] {
    if (!this.demo?.isOpen || !this.preferences?.isOpen) throw new StorageFailure('closed');
    return [this.demo, this.preferences];
  }

  readDemo(): DemoSnapshot {
    const [demo] = this.requireOpen();
    const row = demo.prepare('SELECT payload FROM demo_state WHERE singleton = 1').get();
    if (!row) throw new StorageFailure('corrupt');
    return validateSnapshot(parseStoredJson(row['payload']));
  }

  /** Porta interna para futuros casos de uso; não é uma operação IPC pública. */
  saveDemo(snapshot: DemoSnapshot): DemoSnapshot {
    const [demo] = this.requireOpen();
    const checked = validateSnapshot(snapshot);
    const payload = JSON.stringify(checked);
    validateSnapshot(parseStoredJson(payload));
    transaction(demo, () => {
      const deleted = new Set(this.expenseTrashState().trash.map((item) => item.movement.id));
      if (checked.facts.movements.some((m) => deleted.has(m.id)))
        throw new StorageFailure('invalid-request');
      const rules = recordRuleArrivals(this.readRuleState(), checked.facts.movements);
      const result = demo
        .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
        .run(payload);
      if (Number(result.changes) !== 1) throw new StorageFailure('corrupt');
      this.writeRuleState(rules);
    });
    return this.readDemo();
  }

  restoreDemo(): DemoSnapshot {
    const [demo] = this.requireOpen();
    transaction(demo, () => {
      const fresh = withCommitmentDetails(
        withCommitments(withCardRefund(withSecondCard(withSeptemberHistory(freshDemo())))),
      );
      const profiles = demo
        .prepare('UPDATE subscription_catalogue SET payload = ? WHERE singleton = 1')
        .run(JSON.stringify(initialSubscriptions(fresh)));
      if (Number(profiles.changes) !== 1) throw new StorageFailure('corrupt');
      const facts = demo
        .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
        .run(JSON.stringify(fresh));
      const categories = demo
        .prepare('UPDATE category_state SET payload = ? WHERE singleton = 1')
        .run(JSON.stringify(initialCategories()));
      if (Number(facts.changes) !== 1 || Number(categories.changes) !== 1)
        throw new StorageFailure('corrupt');
      this.writeRuleState(initialCategoryRules(fresh.facts.movements));
      this.writeMerchants(initialMerchants(fresh));
      demo.exec('DELETE FROM expense_requests');
      demo.exec('DELETE FROM subscription_edits');
      demo.exec('DELETE FROM subscription_images');
      demo.exec('DELETE FROM subscription_requests');
      demo.exec('DELETE FROM expense_edits');
      demo.exec('DELETE FROM commitment_requests');
      demo.exec('DELETE FROM commitment_edits');
      demo.exec('DELETE FROM commitment_payments');
      demo.exec('DELETE FROM commitment_payment_changes');
      demo.exec('DELETE FROM commitment_series_requests');
      demo.exec('DELETE FROM commitment_series_changes');
      demo.exec('DELETE FROM expense_trash');
      demo.exec('DELETE FROM expense_lifecycle_requests');
    });
    return this.readDemo();
  }

  getMerchants(): MerchantCatalogue {
    const [demo] = this.requireOpen();
    const row = demo.prepare('SELECT payload FROM merchant_state WHERE singleton = 1').get();
    if (!row) throw new StorageFailure('corrupt');
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 1)
      throw new StorageFailure('incompatible');
    try {
      return parseMerchantCatalogue(raw);
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  private writeMerchants(value: MerchantCatalogue): void {
    const [demo] = this.requireOpen();
    if (
      Number(
        demo
          .prepare('UPDATE merchant_state SET payload = ? WHERE singleton = 1')
          .run(JSON.stringify(value)).changes,
      ) !== 1
    )
      throw new StorageFailure('corrupt');
  }
  createExpense(value: unknown): ExpenseCreated {
    let input;
    try {
      input = parseCreateExpense(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const payload = JSON.stringify(input);
    const [demo] = this.requireOpen();
    return transaction(demo, () => {
      const prior = demo
        .prepare('SELECT payload, movement_id FROM expense_requests WHERE request_id = ?')
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload) throw new StorageFailure('invalid-request');
        if (this.expenseDeleted(prior['movement_id'] as string))
          throw new StorageFailure('invalid-request');
        const snapshot = this.readDemo();
        if (
          !snapshot.facts.movements.some(
            (m) =>
              m.id === prior['movement_id'] &&
              m.kind === 'expense' &&
              m.origin.kind === 'manual' &&
              m.origin.externalId === input.requestId,
          )
        )
          throw new StorageFailure('corrupt');
        return {
          movementId: prior['movement_id'] as string,
          snapshot,
          categories: this.readCategories(),
          rules: this.getCategoryRules(),
          merchants: this.getMerchants(),
        };
      }
      const movementId = randomUUID();
      const oldRules = this.readRuleState();
      let next;
      try {
        next = planExpense(
          this.readDemo(),
          this.readCategories(),
          this.getMerchants(),
          input,
          movementId,
          randomUUID(),
        );
      } catch {
        throw new StorageFailure('invalid-request');
      }
      const rules = recordRuleArrivals(oldRules, next.snapshot.facts.movements);
      validateSnapshot(next.snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(next.snapshot)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      if (
        Number(
          demo
            .prepare('UPDATE category_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(next.categories)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      this.writeMerchants(next.merchants);
      this.writeRuleState(rules);
      demo
        .prepare('INSERT INTO expense_requests VALUES (?, ?, ?)')
        .run(input.requestId, payload, movementId);
      return { movementId, ...next, rules: ruleCatalogue(rules) };
    });
  }

  private expenseEditDraft(id: string): ExpenseEditDraft {
    const [demo] = this.requireOpen();
    const snapshot = this.readDemo();
    const movement = snapshot.facts.movements.find((m) => m.id === id);
    const receipt = demo
      .prepare('SELECT payload FROM expense_requests WHERE movement_id = ?')
      .get(id);
    if (!movement || !editableExpense(movement) || !receipt || this.expenseDeleted(id))
      throw new StorageFailure('invalid-request');
    const creation = parseCreateExpense(parseStoredJson(receipt['payload']));
    if (movement.origin.externalId !== creation.requestId) throw new StorageFailure('corrupt');
    const categories = this.readCategories(),
      rules = this.getCategoryRules();
    const token = this.expenseToken(movement, categories, rules, snapshot.facts.commitments);
    const effective = categorizedMovements([movement], categories, rules.assignments)[0]!;
    return {
      movementId: id,
      snapshot,
      categories,
      rules,
      merchants: this.getMerchants(),
      token,
      effectiveCategoryId: effective.kind === 'expense' ? effective.categoryId : null,
    };
  }
  private expenseToken(
    movement: CashMovement,
    categories: CategoryState,
    rules: RuleCatalogue,
    commitments: DemoSnapshot['facts']['commitments'],
  ): string {
    const id = movement.id;
    return createHash('sha256')
      .update(
        JSON.stringify([
          movement,
          categories.classifications.find((c) => c.movementId === id) ?? null,
          rules.assignments.find((a) => a.movementId === id) ?? null,
          this.expenseEditRevision(id),
          this.expenseLifecycleRevision(id),
          this.expensePaymentRevision(id),
          commitments?.filter((item) => item.paymentMovementId === id) ?? [],
        ]),
      )
      .digest('hex');
  }
  private expenseDeleted(id: string): boolean {
    return (
      this.requireOpen()[0]
        .prepare('SELECT deleted FROM expense_trash WHERE movement_id = ?')
        .get(id)?.['deleted'] === 1
    );
  }
  private expenseLifecycleRevision(id: string): number {
    const revision =
      this.requireOpen()[0]
        .prepare('SELECT revision FROM expense_trash WHERE movement_id = ?')
        .get(id)?.['revision'] ?? 0;
    if (!Number.isSafeInteger(revision) || (revision as number) < 0)
      throw new StorageFailure('corrupt');
    return revision as number;
  }
  private expenseTrashState(): ExpenseTrashState {
    const [demo] = this.requireOpen();
    const snapshot = this.readDemo(),
      categories = this.readCategories(),
      rules = this.getCategoryRules();
    const rows = demo
      .prepare('SELECT movement_id, payload, position FROM expense_trash WHERE deleted = 1')
      .all();
    const movements = rows.map((row) => {
      const movement = parseStoredJson(row['payload']) as CashMovement;
      try {
        if (
          !movement ||
          !editableExpense(movement) ||
          movement.id !== row['movement_id'] ||
          !Number.isSafeInteger(row['position']) ||
          (row['position'] as number) < 0
        )
          throw new Error();
        const receipt = demo
          .prepare('SELECT payload FROM expense_requests WHERE movement_id = ?')
          .get(movement.id);
        if (
          !receipt ||
          parseCreateExpense(parseStoredJson(receipt['payload'])).requestId !==
            movement.origin.externalId
        )
          throw new Error();
        return movement;
      } catch {
        throw new StorageFailure('corrupt');
      }
    });
    validateSnapshot({
      ...snapshot,
      facts: { ...snapshot.facts, movements: [...snapshot.facts.movements, ...movements] },
    });
    const effective = new Map(
      categorizedMovements(movements, categories, rules.assignments).map((m) => [m.id, m]),
    );
    const trash: DeletedExpense[] = movements
      .map((movement) => {
        const current = effective.get(movement.id)!;
        return {
          movement,
          token: this.expenseToken(movement, categories, rules, snapshot.facts.commitments),
          effectiveCategoryId: current.kind === 'expense' ? current.categoryId : null,
        };
      })
      .sort(
        (a, b) =>
          b.movement.on.localeCompare(a.movement.on) || a.movement.id.localeCompare(b.movement.id),
      );
    return { snapshot, categories, rules, merchants: this.getMerchants(), trash };
  }
  getExpenseTrash(): ExpenseTrashState {
    return transaction(this.requireOpen()[0], () => this.expenseTrashState());
  }
  deleteExpense(value: unknown): ExpenseLifecycleResult {
    return this.changeExpenseLifecycle(value, 'delete');
  }
  recoverExpense(value: unknown): ExpenseLifecycleResult {
    return this.changeExpenseLifecycle(value, 'recover');
  }
  private changeExpenseLifecycle(
    value: unknown,
    operation: 'delete' | 'recover',
  ): ExpenseLifecycleResult {
    let input;
    try {
      input = parseExpenseLifecycle(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const payload = JSON.stringify(input),
      [demo] = this.requireOpen();
    return transaction(demo, () => {
      const prior = demo
        .prepare(
          'SELECT payload, movement_id, operation FROM expense_lifecycle_requests WHERE request_id = ?',
        )
        .get(input.requestId);
      if (prior) {
        if (
          prior['payload'] !== payload ||
          prior['movement_id'] !== input.movementId ||
          prior['operation'] !== operation
        )
          throw new StorageFailure('invalid-request');
        return {
          ...this.expenseTrashState(),
          movementId: input.movementId,
          deleted: this.expenseDeleted(input.movementId),
        };
      }
      let snapshot: DemoSnapshot;
      let movement: CashMovement;
      let position: number;
      if (operation === 'delete') {
        const current = this.expenseEditDraft(input.movementId);
        if (current.token !== input.expectedToken) throw new StorageFailure('invalid-request');
        position = current.snapshot.facts.movements.findIndex((m) => m.id === input.movementId);
        movement = current.snapshot.facts.movements[position]!;
        try {
          snapshot = planExpenseDeletion(current.snapshot, input.movementId);
        } catch {
          throw new StorageFailure('invalid-request');
        }
      } else {
        const current = this.expenseTrashState(),
          item = current.trash.find((item) => item.movement.id === input.movementId);
        if (!item || item.token !== input.expectedToken)
          throw new StorageFailure('invalid-request');
        movement = item.movement;
        position = demo
          .prepare('SELECT position FROM expense_trash WHERE movement_id = ?')
          .get(input.movementId)?.['position'] as number;
        try {
          snapshot = planExpenseRecovery(current.snapshot, movement, position);
        } catch {
          throw new StorageFailure('invalid-request');
        }
      }
      const revision = this.expenseLifecycleRevision(input.movementId) + 1;
      if (!Number.isSafeInteger(revision)) throw new StorageFailure('corrupt');
      validateSnapshot(snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(snapshot)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      demo
        .prepare(
          `INSERT INTO expense_trash VALUES (?, ?, ?, ?, ?) ON CONFLICT(movement_id) DO UPDATE SET payload = excluded.payload, position = excluded.position, revision = excluded.revision, deleted = excluded.deleted`,
        )
        .run(
          input.movementId,
          JSON.stringify(movement),
          position,
          revision,
          operation === 'delete' ? 1 : 0,
        );
      demo
        .prepare('INSERT INTO expense_lifecycle_requests VALUES (?, ?, ?, ?)')
        .run(input.requestId, operation, input.movementId, payload);
      return {
        ...this.expenseTrashState(),
        movementId: input.movementId,
        deleted: operation === 'delete',
      };
    });
  }
  private expenseEditRevision(id: string): number {
    const [demo] = this.requireOpen();
    const revision = demo
      .prepare(
        'SELECT coalesce(max(revision), 0) AS revision FROM expense_edits WHERE movement_id = ?',
      )
      .get(id)?.['revision'];
    if (!Number.isSafeInteger(revision) || (revision as number) < 0)
      throw new StorageFailure('corrupt');
    return revision as number;
  }
  getExpenseEdit(value: unknown): ExpenseEditDraft {
    let id;
    try {
      id = parseExpenseEditId(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    return transaction(this.requireOpen()[0], () => this.expenseEditDraft(id));
  }
  editExpense(value: unknown): ExpenseCreated {
    let input;
    try {
      input = parseEditExpense(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const payload = JSON.stringify(input),
      [demo] = this.requireOpen();
    return transaction(demo, () => {
      const prior = demo
        .prepare('SELECT payload, movement_id FROM expense_edits WHERE request_id = ?')
        .get(input.requestId);
      if (prior) {
        if (prior['payload'] !== payload || prior['movement_id'] !== input.movementId)
          throw new StorageFailure('invalid-request');
        return this.expenseEditDraft(input.movementId);
      }
      const current = this.expenseEditDraft(input.movementId);
      if (current.token !== input.expectedToken) throw new StorageFailure('invalid-request');
      let next;
      try {
        next = planExpenseEdit(
          current.snapshot,
          current.categories,
          current.merchants,
          input,
          randomUUID(),
        );
      } catch {
        throw new StorageFailure('invalid-request');
      }
      validateSnapshot(next.snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(next.snapshot)).changes,
        ) !== 1 ||
        Number(
          demo
            .prepare('UPDATE category_state SET payload = ? WHERE singleton = 1')
            .run(JSON.stringify(next.categories)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      this.writeMerchants(next.merchants);
      const revision = this.expenseEditRevision(input.movementId) + 1;
      if (!Number.isSafeInteger(revision)) throw new StorageFailure('corrupt');
      demo
        .prepare('INSERT INTO expense_edits VALUES (?, ?, ?, ?)')
        .run(input.requestId, input.movementId, payload, revision);
      return { movementId: input.movementId, ...next, rules: current.rules };
    });
  }

  readCategories(): CategoryState {
    const [demo] = this.requireOpen();
    const row = demo.prepare('SELECT payload FROM category_state WHERE singleton = 1').get();
    if (!row) throw new StorageFailure('corrupt');
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 1)
      throw new StorageFailure('incompatible');
    try {
      return parseCategoryState(raw);
    } catch {
      throw new StorageFailure('corrupt');
    }
  }

  saveCategory(value: unknown): CategoryState {
    const input = parseCategoryRequest(value);
    return this.changeCategories((state) => saveCategory(state, input, randomUUID()));
  }

  classifyMovement(value: unknown): CategoryState {
    const input = parseClassificationRequest(value);
    return this.changeCategories((state) =>
      classifyMovement(state, input, this.readDemo().facts.movements),
    );
  }

  classifyMerchant(value: unknown): CategoryState {
    const input = parseMerchantRequest(value);
    return this.changeCategories((state) =>
      classifyMerchant(this.readDemo(), state, input, this.readRuleState().assignments),
    );
  }

  private readRuleState(): CategoryRuleState {
    const [demo] = this.requireOpen();
    const row = demo.prepare('SELECT payload FROM category_rules WHERE singleton = 1').get();
    if (!row) throw new StorageFailure('corrupt');
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 1)
      throw new StorageFailure('incompatible');
    try {
      const state = parseCategoryRuleState(raw);
      validateRuleCategories(state, this.readCategories());
      const known = new Set(state.knownMovementIds);
      if (this.readDemo().facts.movements.some((m) => !known.has(m.id)))
        throw new Error('Registro de entrada incompleto.');
      return state;
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  private writeRuleState(state: CategoryRuleState): void {
    const [demo] = this.requireOpen();
    const result = demo
      .prepare('UPDATE category_rules SET payload = ? WHERE singleton = 1')
      .run(JSON.stringify(state));
    if (Number(result.changes) !== 1) throw new StorageFailure('corrupt');
  }
  getCategoryRules(): RuleCatalogue {
    return ruleCatalogue(this.readRuleState());
  }
  saveCategoryRule(value: unknown): RuleCatalogue {
    const input = parseRuleRequest(value);
    const [demo] = this.requireOpen();
    return transaction(demo, () => {
      const state = this.readRuleState();
      let next: CategoryRuleState;
      try {
        next = saveCategoryRule(
          state,
          input,
          this.readCategories(),
          this.readDemo().facts.movements,
        );
      } catch {
        throw new StorageFailure('invalid-request');
      }
      this.writeRuleState(next);
      return ruleCatalogue(next);
    });
  }

  private changeCategories(change: (state: CategoryState) => CategoryState): CategoryState {
    const [demo] = this.requireOpen();
    return transaction(demo, () => {
      const current = this.readCategories();
      let next: CategoryState;
      try {
        next = change(current);
      } catch {
        throw new StorageFailure('invalid-request');
      }
      const result = demo
        .prepare('UPDATE category_state SET payload = ? WHERE singleton = 1')
        .run(JSON.stringify(next));
      if (Number(result.changes) !== 1) throw new StorageFailure('corrupt');
      return next;
    });
  }

  readPreferences(): FinancePreferences {
    const [, preferences] = this.requireOpen();
    const row = preferences
      .prepare("SELECT payload FROM preferences WHERE key = 'finance.v3'")
      .get();
    if (!row) throw new StorageFailure('corrupt');
    try {
      return parsePreferences(parseStoredJson(row['payload']));
    } catch {
      throw new StorageFailure('corrupt');
    }
  }

  savePreferences(value: unknown): FinancePreferences {
    const checked = parsePreferences(value);
    const previous = this.readPreferences();
    const snapshot = this.readDemo();
    for (const rule of checked.cycleReferences) {
      const before = previous.cycleReferences.find((item) => item.accountId === rule.accountId);
      if (JSON.stringify(before) === JSON.stringify(rule)) continue;
      if (
        !snapshot.facts.accounts.some((account) => account.id === rule.accountId) ||
        (rule.referenceCardId &&
          !snapshot.facts.cards.some(
            (card) => card.id === rule.referenceCardId && card.accountId === rule.accountId,
          )) ||
        (rule.salaryDay !== null &&
          (rule.salaryDay !== before?.salaryDay || rule.salaryFrom !== before?.salaryFrom) &&
          rule.salaryFrom !== snapshot.asOf)
      )
        throw new StorageFailure('invalid-request');
    }
    const [, preferences] = this.requireOpen();
    transaction(preferences, () => {
      const result = preferences
        .prepare('UPDATE preferences SET payload = ? WHERE key = ?')
        .run(JSON.stringify(checked), 'finance.v3');
      if (Number(result.changes) !== 1) throw new StorageFailure('corrupt');
    });
    return this.readPreferences();
  }

  close(): void {
    if (this.demo?.isOpen) this.demo.close();
    if (this.preferences?.isOpen) this.preferences.close();
  }

  readCardLayout(): CardLayout | null {
    const [, preferences] = this.requireOpen();
    const row = preferences
      .prepare(
        "SELECT payload FROM preferences WHERE key IN ('layout.finance-general.v3', 'layout.finance-general.v2', 'layout.finance-general.v1') ORDER BY key DESC LIMIT 1",
      )
      .get();
    if (!row) return null;
    const raw = parseStoredJson(row['payload']);
    if (
      raw &&
      typeof raw === 'object' &&
      'version' in raw &&
      raw.version !== 1 &&
      raw.version !== 2 &&
      raw.version !== 3
    )
      throw new StorageFailure('incompatible');
    try {
      return parseCardLayout(raw, 'finance-general');
    } catch {
      throw new StorageFailure('corrupt');
    }
  }

  readStatementLayout(): StatementLayout | null {
    const [, preferences] = this.requireOpen();
    const row = preferences
      .prepare("SELECT payload FROM preferences WHERE key = 'layout.finance-statement.v1'")
      .get();
    if (!row) return null;
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 1)
      throw new StorageFailure('incompatible');
    try {
      return parseStatementLayout(raw);
    } catch {
      throw new StorageFailure('corrupt');
    }
  }

  saveStatementLayout(value: unknown): StatementLayout {
    const checked = parseStatementLayout(value);
    this.readStatementLayout();
    const [, preferences] = this.requireOpen();
    transaction(preferences, () => {
      preferences
        .prepare(
          "INSERT INTO preferences (key, payload) VALUES ('layout.finance-statement.v1', ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload",
        )
        .run(JSON.stringify(checked));
    });
    return this.readStatementLayout()!;
  }

  saveCardLayout(value: unknown): CardLayout {
    const checked = parseCardLayout(value, 'finance-general');
    this.readCardLayout();
    return this.writeCardLayout(checked);
  }

  private writeCardLayout(checked: CardLayout): CardLayout {
    const [, preferences] = this.requireOpen();
    transaction(preferences, () => {
      preferences
        .prepare(
          "INSERT INTO preferences (key, payload) VALUES ('layout.finance-general.v3', ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload",
        )
        .run(JSON.stringify(checked));
    });
    return this.readCardLayout()!;
  }

  restoreCardLayout(): CardLayout {
    return this.writeCardLayout(defaultCardLayout());
  }
  readExpenseAnalysisLayout(): CardLayout | null {
    const row = this.requireOpen()[1]
      .prepare("SELECT payload FROM preferences WHERE key = 'layout.finance-analysis.v1'")
      .get();
    if (!row) return null;
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 3)
      throw new StorageFailure('incompatible');
    try {
      return parseCardLayout(raw, 'finance-analysis');
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  createSubscription(value: unknown): SubscriptionCreated {
    return this.saveSubscription(value, 'create');
  }
  editSubscription(value: unknown): SubscriptionCreated {
    return this.saveSubscription(value, 'edit');
  }
  private saveSubscription(value: unknown, operation: 'create' | 'edit'): SubscriptionCreated {
    let input, edit, png;
    try {
      edit = operation === 'edit' ? parseEditSubscription(value) : null;
      input = edit ?? parseCreateSubscription(value);
      png = input.imagePng ? subscriptionPng(input.imagePng) : null;
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const [demo] = this.requireOpen();
    return transaction(demo, () => {
      const snapshot = this.readDemo(),
        catalogue = this.readSubscriptionCatalogue();
      const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
      const prior = demo
        .prepare(
          edit
            ? 'SELECT subscription_id, payload_hash FROM subscription_edits WHERE request_id=?'
            : 'SELECT subscription_id, payload_hash FROM subscription_requests WHERE request_id=?',
        )
        .get(input.requestId);
      if (prior) {
        if (prior['payload_hash'] !== hash) throw new StorageFailure('invalid-request');
        const id = prior['subscription_id'] as string;
        if (
          !catalogue.services.some((item) => item.id === id) ||
          !snapshot.facts.subscriptions.some((item) => item.id === id)
        )
          throw new StorageFailure('corrupt');
        return { subscriptionId: id, snapshot, catalogue };
      }
      if (edit) {
        const profile = catalogue.services.find((item) => item.id === edit.subscriptionId);
        if (!profile) throw new StorageFailure('invalid-request');
        if ((profile.revision ?? 0) !== edit.expectedRevision)
          throw new StorageFailure('subscription-conflict');
      }
      let result;
      try {
        result = edit
          ? planSubscriptionEdit(snapshot, catalogue, edit)
          : planSubscription(snapshot, catalogue, input, randomUUID());
      } catch {
        throw new StorageFailure('invalid-request');
      }
      validateSnapshot(result.snapshot);
      if (
        Number(
          demo
            .prepare('UPDATE demo_state SET payload=? WHERE singleton=1')
            .run(JSON.stringify(result.snapshot)).changes,
        ) !== 1 ||
        Number(
          demo
            .prepare('UPDATE subscription_catalogue SET payload=? WHERE singleton=1')
            .run(JSON.stringify(result.catalogue)).changes,
        ) !== 1
      )
        throw new StorageFailure('corrupt');
      if (png)
        demo
          .prepare(
            'INSERT INTO subscription_images VALUES (?,?) ON CONFLICT(subscription_id) DO UPDATE SET png=excluded.png',
          )
          .run(result.subscriptionId, png);
      else if (edit?.imageAction === 'remove')
        demo
          .prepare('DELETE FROM subscription_images WHERE subscription_id=?')
          .run(result.subscriptionId);
      if (edit)
        demo
          .prepare('INSERT INTO subscription_edits VALUES (?,?,?,?)')
          .run(input.requestId, result.subscriptionId, hash, edit.expectedRevision + 1);
      else
        demo
          .prepare('INSERT INTO subscription_requests VALUES (?,?,?)')
          .run(input.requestId, result.subscriptionId, hash);
      return result;
    });
  }
  readSubscriptionImage(value: unknown): string | null {
    let id;
    try {
      id = parseSubscriptionId(value);
    } catch {
      throw new StorageFailure('invalid-request');
    }
    const profile = this.readSubscriptionCatalogue().services.find((item) => item.id === id);
    if (!profile) throw new StorageFailure('invalid-request');
    if (!profile.image) return null;
    const raw = this.requireOpen()[0]
      .prepare('SELECT png FROM subscription_images WHERE subscription_id=?')
      .get(id)?.['png'];
    if (!(raw instanceof Uint8Array)) throw new StorageFailure('corrupt');
    const base64 = Buffer.from(raw).toString('base64');
    try {
      subscriptionPng(base64);
    } catch {
      throw new StorageFailure('corrupt');
    }
    return base64;
  }
  readSubscriptionCatalogue(): SubscriptionCatalogue {
    const row = this.requireOpen()[0]
      .prepare('SELECT payload FROM subscription_catalogue WHERE singleton = 1')
      .get();
    if (!row) throw new StorageFailure('corrupt');
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 1)
      throw new StorageFailure('incompatible');
    try {
      return parseSubscriptionCatalogue(raw, this.readDemo());
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  readSubscriptionCardsLayout(): CardLayout | null {
    const row = this.requireOpen()[1]
      .prepare("SELECT payload FROM preferences WHERE key='layout.finance-subscriptions.v1'")
      .get();
    if (!row) return null;
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 3)
      throw new StorageFailure('incompatible');
    try {
      return parseCardLayout(raw, 'finance-subscriptions');
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  saveSubscriptionCardsLayout(value: unknown): CardLayout {
    const checked = parseCardLayout(value, 'finance-subscriptions');
    const ids = this.readSubscriptionCatalogue().services.map((item) => `subscription:${item.id}`);
    if (checked.cards.length !== ids.length || checked.cards.some((card) => !ids.includes(card.id)))
      throw new StorageFailure('invalid-request');
    this.readSubscriptionCardsLayout();
    const db = this.requireOpen()[1];
    transaction(db, () =>
      db
        .prepare(
          "INSERT INTO preferences(key,payload) VALUES('layout.finance-subscriptions.v1',?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload",
        )
        .run(JSON.stringify(checked)),
    );
    return checked;
  }
  readCommitmentCardsLayout(): CardLayout | null {
    const row = this.requireOpen()[1]
      .prepare("SELECT payload FROM preferences WHERE key='layout.finance-commitments.v1'")
      .get();
    if (!row) return null;
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 3)
      throw new StorageFailure('incompatible');
    try {
      return parseCardLayout(raw, 'finance-commitments');
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  saveCommitmentCardsLayout(value: unknown): CardLayout {
    const checked = parseCardLayout(value, 'finance-commitments');
    this.readCommitmentCardsLayout();
    const db = this.requireOpen()[1];
    transaction(db, () =>
      db
        .prepare(
          "INSERT INTO preferences (key,payload) VALUES ('layout.finance-commitments.v1',?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload",
        )
        .run(JSON.stringify(checked)),
    );
    return checked;
  }
  readCommitmentPreferences(): CommitmentPreferences {
    const row = this.requireOpen()[1]
      .prepare("SELECT payload FROM preferences WHERE key='commitments.v1'")
      .get();
    if (!row) return DEFAULT_COMMITMENT_PREFERENCES;
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 1)
      throw new StorageFailure('incompatible');
    try {
      return parseCommitmentPreferences(raw);
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  saveCommitmentPreferences(value: unknown): CommitmentPreferences {
    const checked = parseCommitmentPreferences(value);
    this.readCommitmentPreferences();
    const db = this.requireOpen()[1];
    transaction(db, () =>
      db
        .prepare(
          "INSERT INTO preferences (key,payload) VALUES ('commitments.v1',?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload",
        )
        .run(JSON.stringify(checked)),
    );
    return checked;
  }
  readInvoiceCardsLayout(): CardLayout | null {
    const row = this.requireOpen()[1]
      .prepare("SELECT payload FROM preferences WHERE key = 'layout.finance-invoices.v1'")
      .get();
    if (!row) return null;
    const raw = parseStoredJson(row['payload']);
    if (
      raw &&
      typeof raw === 'object' &&
      'version' in raw &&
      raw.version !== 3 &&
      raw.version !== 4
    )
      throw new StorageFailure('incompatible');
    try {
      return parseCardLayout(raw, 'finance-invoices');
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  saveInvoiceCardsLayout(value: unknown): CardLayout {
    const checked = parseCardLayout(value, 'finance-invoices');
    this.readInvoiceCardsLayout();
    const db = this.requireOpen()[1];
    transaction(db, () =>
      db
        .prepare(
          "INSERT INTO preferences (key, payload) VALUES ('layout.finance-invoices.v1', ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload",
        )
        .run(JSON.stringify(checked)),
    );
    return this.readInvoiceCardsLayout()!;
  }
  readExpenseChartsLayout(): CardLayout | null {
    const row = this.requireOpen()[1]
      .prepare("SELECT payload FROM preferences WHERE key = 'layout.finance-charts.v1'")
      .get();
    if (!row) return null;
    const raw = parseStoredJson(row['payload']);
    if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 3)
      throw new StorageFailure('incompatible');
    try {
      return parseCardLayout(raw, 'finance-charts');
    } catch {
      throw new StorageFailure('corrupt');
    }
  }
  saveExpenseChartsLayout(value: unknown): CardLayout {
    const checked = parseCardLayout(value, 'finance-charts');
    this.readExpenseChartsLayout();
    const db = this.requireOpen()[1];
    transaction(db, () =>
      db
        .prepare(
          "INSERT INTO preferences (key, payload) VALUES ('layout.finance-charts.v1', ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload",
        )
        .run(JSON.stringify(checked)),
    );
    return this.readExpenseChartsLayout()!;
  }
  saveExpenseAnalysisLayout(value: unknown): CardLayout {
    const checked = parseCardLayout(value, 'finance-analysis');
    this.readExpenseAnalysisLayout();
    const db = this.requireOpen()[1];
    transaction(db, () =>
      db
        .prepare(
          "INSERT INTO preferences (key, payload) VALUES ('layout.finance-analysis.v1', ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload",
        )
        .run(JSON.stringify(checked)),
    );
    return this.readExpenseAnalysisLayout()!;
  }
}
