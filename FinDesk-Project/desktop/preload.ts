import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopApi, DesktopRuntimeInfo } from '../shared/desktop-api';
import type { StorageApi } from '../shared/storage-api';

// O preload com sandbox não carrega módulos locais. O contrato é importado somente como tipo.
const api: DesktopApi = Object.freeze({
  getRuntimeInfo: (): Promise<DesktopRuntimeInfo> => ipcRenderer.invoke('findesk:runtime-info'),
  storage: Object.freeze<StorageApi>({
    getCommitmentSeries: (id) => ipcRenderer.invoke('findesk:commitment-series-read', id),
    changeCommitmentSeries: (value) =>
      ipcRenderer.invoke('findesk:commitment-series-change', value),
    createCommitment: (value) => ipcRenderer.invoke('findesk:commitment-create', value),
    createCommitmentSeries: (value) =>
      ipcRenderer.invoke('findesk:commitment-series-create', value),
    getCommitmentEdit: (id) => ipcRenderer.invoke('findesk:commitment-edit-read', id),
    editCommitment: (value) => ipcRenderer.invoke('findesk:commitment-edit', value),
    getCommitmentPayment: (id) => ipcRenderer.invoke('findesk:commitment-payment-read', id),
    getCommitmentPaymentCorrection: (id) =>
      ipcRenderer.invoke('findesk:commitment-payment-correction-read', id),
    correctCommitmentPayment: (value) =>
      ipcRenderer.invoke('findesk:commitment-payment-correct', value),
    registerCommitmentPayment: (value) =>
      ipcRenderer.invoke('findesk:commitment-payment-register', value),
    getCommitmentCardsLayout: () => ipcRenderer.invoke('findesk:commitment-cards-layout-read'),
    getSubscriptionCatalogue: () => ipcRenderer.invoke('findesk:subscription-catalogue-read'),
    editSubscription: (value) => ipcRenderer.invoke('findesk:subscription-edit', value),
    createSubscription: (value) => ipcRenderer.invoke('findesk:subscription-create', value),
    getSubscriptionImage: (id) => ipcRenderer.invoke('findesk:subscription-image-read', id),
    getSubscriptionCardsLayout: () => ipcRenderer.invoke('findesk:subscription-cards-layout-read'),
    saveSubscriptionCardsLayout: (value) =>
      ipcRenderer.invoke('findesk:subscription-cards-layout-save', value),
    saveCommitmentCardsLayout: (value) =>
      ipcRenderer.invoke('findesk:commitment-cards-layout-save', value),
    getCommitmentPreferences: () => ipcRenderer.invoke('findesk:commitment-preferences-read'),
    saveCommitmentPreferences: (value) =>
      ipcRenderer.invoke('findesk:commitment-preferences-save', value),
    getInvoiceCardsLayout: () => ipcRenderer.invoke('findesk:invoice-cards-layout-read'),
    saveInvoiceCardsLayout: (value) =>
      ipcRenderer.invoke('findesk:invoice-cards-layout-save', value),
    getExpenseChartsLayout: () => ipcRenderer.invoke('findesk:expense-charts-layout-read'),
    saveExpenseChartsLayout: (value) =>
      ipcRenderer.invoke('findesk:expense-charts-layout-save', value),
    getExpenseAnalysisLayout: () => ipcRenderer.invoke('findesk:expense-analysis-layout-read'),
    saveExpenseAnalysisLayout: (value) =>
      ipcRenderer.invoke('findesk:expense-analysis-layout-save', value),
    getExpenseTrash: () => ipcRenderer.invoke('findesk:expense-trash-read'),
    deleteExpense: (value) => ipcRenderer.invoke('findesk:expense-delete', value),
    recoverExpense: (value) => ipcRenderer.invoke('findesk:expense-recover', value),
    getExpenseEdit: (id) => ipcRenderer.invoke('findesk:expense-edit-read', id),
    editExpense: (value) => ipcRenderer.invoke('findesk:expense-edit', value),
    getMerchants: () => ipcRenderer.invoke('findesk:merchants-read'),
    createExpense: (value) => ipcRenderer.invoke('findesk:expense-create', value),
    getCategoryRules: () => ipcRenderer.invoke('findesk:category-rules-read'),
    saveCategoryRule: (value) => ipcRenderer.invoke('findesk:category-rule-save', value),
    getCategories: () => ipcRenderer.invoke('findesk:categories-read'),
    saveCategory: (value) => ipcRenderer.invoke('findesk:category-save', value),
    classifyMovement: (value) => ipcRenderer.invoke('findesk:movement-classify', value),
    classifyMerchant: (value) => ipcRenderer.invoke('findesk:merchant-classify', value),
    getStatus: () => ipcRenderer.invoke('findesk:storage-status'),
    getDemo: () => ipcRenderer.invoke('findesk:demo-read'),
    getPreferences: () => ipcRenderer.invoke('findesk:preferences-read'),
    savePreferences: (value) => ipcRenderer.invoke('findesk:preferences-save', value),
    restoreDemoData: (confirmation) => ipcRenderer.invoke('findesk:demo-restore', confirmation),
    getCardLayout: () => ipcRenderer.invoke('findesk:card-layout-read'),
    getStatementLayout: () => ipcRenderer.invoke('findesk:statement-layout-read'),
    saveStatementLayout: (layout) => ipcRenderer.invoke('findesk:statement-layout-save', layout),
    saveCardLayout: (layout) => ipcRenderer.invoke('findesk:card-layout-save', layout),
    restoreCardLayout: (confirmation) =>
      ipcRenderer.invoke('findesk:card-layout-restore', confirmation),
  }),
});

contextBridge.exposeInMainWorld('finDesk', api);
