import { parentPort, workerData } from 'node:worker_threads';
import { failure, validateRequest } from './contracts';
import { DemoStore } from './store';

const port = parentPort;
if (!port) throw new Error('Armazenamento exige worker dedicado.');
let store: DemoStore;
try {
  store = new DemoStore((workerData as { directory: string }).directory);
  port.postMessage({ id: 0, result: { ok: true, value: store.info() } });
  port.on('message', (raw: unknown) => {
    let id = -1;
    try {
      if (raw && typeof raw === 'object' && 'id' in raw && Number.isSafeInteger(raw.id))
        id = raw.id as number;
      const request = validateRequest(raw);
      id = request.id;
      let value: unknown;
      switch (request.operation) {
        case 'edit-subscription':
          value = store.editSubscription(request.payload);
          break;
        case 'create-subscription':
          value = store.createSubscription(request.payload);
          break;
        case 'read-subscription-image':
          value = store.readSubscriptionImage(request.payload);
          break;
        case 'read-subscription-catalogue':
          value = store.readSubscriptionCatalogue();
          break;
        case 'read-subscription-cards-layout':
          value = store.readSubscriptionCardsLayout();
          break;
        case 'save-subscription-cards-layout':
          value = store.saveSubscriptionCardsLayout(request.payload);
          break;
        case 'read-commitment-series':
          value = store.getCommitmentSeries(request.payload);
          break;
        case 'change-commitment-series':
          value = store.changeCommitmentSeries(request.payload);
          break;
        case 'create-commitment-series':
          value = store.createCommitmentSeries(request.payload);
          break;
        case 'read-commitment-payment-correction':
          value = store.getCommitmentPaymentCorrection(request.payload);
          break;
        case 'correct-commitment-payment':
          value = store.correctCommitmentPayment(request.payload);
          break;
        case 'read-commitment-payment':
          value = store.getCommitmentPayment(request.payload);
          break;
        case 'register-commitment-payment':
          value = store.registerCommitmentPayment(request.payload);
          break;
        case 'read-commitment-edit':
          value = store.getCommitmentEdit(request.payload);
          break;
        case 'edit-commitment':
          value = store.editCommitment(request.payload);
          break;
        case 'create-commitment':
          value = store.createCommitment(request.payload);
          break;
        case 'read-commitment-cards-layout':
          value = store.readCommitmentCardsLayout();
          break;
        case 'save-commitment-cards-layout':
          value = store.saveCommitmentCardsLayout(request.payload);
          break;
        case 'read-commitment-preferences':
          value = store.readCommitmentPreferences();
          break;
        case 'save-commitment-preferences':
          value = store.saveCommitmentPreferences(request.payload);
          break;
        case 'read-invoice-cards-layout':
          value = store.readInvoiceCardsLayout();
          break;
        case 'save-invoice-cards-layout':
          value = store.saveInvoiceCardsLayout(request.payload);
          break;
        case 'read-expense-charts-layout':
          value = store.readExpenseChartsLayout();
          break;
        case 'save-expense-charts-layout':
          value = store.saveExpenseChartsLayout(request.payload);
          break;
        case 'read-expense-analysis-layout':
          value = store.readExpenseAnalysisLayout();
          break;
        case 'save-expense-analysis-layout':
          value = store.saveExpenseAnalysisLayout(request.payload);
          break;
        case 'read-expense-trash':
          value = store.getExpenseTrash();
          break;
        case 'delete-expense':
          value = store.deleteExpense(request.payload);
          break;
        case 'recover-expense':
          value = store.recoverExpense(request.payload);
          break;
        case 'read-expense-edit':
          value = store.getExpenseEdit(request.payload);
          break;
        case 'edit-expense':
          value = store.editExpense(request.payload);
          break;
        case 'read-merchants':
          value = store.getMerchants();
          break;
        case 'create-expense':
          value = store.createExpense(request.payload);
          break;
        case 'read-category-rules':
          value = store.getCategoryRules();
          break;
        case 'save-category-rule':
          value = store.saveCategoryRule(request.payload);
          break;
        case 'classify-merchant':
          value = store.classifyMerchant(request.payload);
          break;
        case 'read-categories':
          value = store.readCategories();
          break;
        case 'save-category':
          value = store.saveCategory(request.payload);
          break;
        case 'classify-movement':
          value = store.classifyMovement(request.payload);
          break;
        case 'read-demo':
          value = store.readDemo();
          break;
        case 'read-preferences':
          value = store.readPreferences();
          break;
        case 'save-preferences':
          value = store.savePreferences(request.payload);
          break;
        case 'restore-demo':
          value = store.restoreDemo();
          break;
        case 'read-card-layout':
          value = store.readCardLayout();
          break;
        case 'read-statement-layout':
          value = store.readStatementLayout();
          break;
        case 'save-statement-layout':
          value = store.saveStatementLayout(request.payload);
          break;
        case 'save-card-layout':
          value = store.saveCardLayout(request.payload);
          break;
        case 'restore-card-layout':
          value = store.restoreCardLayout();
          break;
        case 'close':
          store.close();
          value = null;
          break;
      }
      port.postMessage({ id, result: { ok: true, value } });
      if (request.operation === 'close') port.close();
    } catch (error) {
      port.postMessage({ id, result: failure(error) });
    }
  });
} catch (error) {
  port.postMessage({ id: 0, result: failure(error) });
  port.close();
}
