import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeTheme,
  nativeImage,
  net,
  protocol,
  session,
  type IpcMainInvokeEvent,
} from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RUNTIME_INFO_CHANNEL, type DesktopRuntimeInfo } from '../shared/desktop-api';
import { PRODUCT } from '../shared/product';
import { STORAGE_CHANNELS } from '../shared/storage-api';
import { StorageClient } from './storage/client';
import {
  failure,
  parsePreferences,
  parseLayoutRequest,
  parseStatementLayoutRequest,
  parseCategoryRequest,
  parseClassificationRequest,
  parseMerchantRequest,
  parseRuleRequest,
  parseExpenseRequest,
  parseExpenseEditRead,
  parseExpenseEditRequest,
  parseExpenseLifecycleRequest,
  parseExpenseAnalysisLayoutRequest,
  parseExpenseChartsLayoutRequest,
  parseInvoiceCardsLayoutRequest,
  parseCommitmentCardsLayoutRequest,
  parseSubscriptionCardsLayoutRequest,
  parseCommitmentPreferencesRequest,
  parseCommitmentRequest,
  parseCommitmentEditRead,
  parseCommitmentEditRequest,
  parseCommitmentPaymentRequest,
  parseCommitmentPaymentCorrectionRequest,
  parseCommitmentSeriesRequest,
  parseCommitmentPaymentRead,
  parseSeriesChangeRequest,
  StorageFailure,
} from './storage/contracts';
import { storageDirectory } from './storage/paths';
import {
  parseCreateSubscription,
  parseEditSubscription,
  parseSubscriptionId,
} from '../application/subscription-creation';
import { subscriptionPng } from './storage/subscription-image';
import {
  APP_PAGE,
  DEVELOPMENT_ORIGIN,
  contentSecurityPolicy,
  isTrustedPageUrl,
  resolveAssetPath,
} from './security';

protocol.registerSchemesAsPrivileged([
  { scheme: 'findesk', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const development = !app.isPackaged && process.argv.includes('--dev');
const smokeTest = !app.isPackaged && process.env['FINDESK_TEST_MODE'] === '1';
let mainWindow: BrowserWindow | null = null;
let storage: StorageClient | undefined;

function trustedSender(event: IpcMainInvokeEvent): boolean {
  return (
    !!mainWindow &&
    event.sender === mainWindow.webContents &&
    event.senderFrame === event.sender.mainFrame &&
    isTrustedPageUrl(event.senderFrame.url, development)
  );
}

async function createWindow(): Promise<void> {
  const window = new BrowserWindow({
    title: PRODUCT.name,
    icon: join(
      app.getAppPath(),
      development ? 'public/brand/app-icon.ico' : 'dist/renderer/browser/brand/app-icon.ico',
    ),
    width: 1380,
    height: 900,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#111416',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      devTools: development || smokeTest,
      // Testes ocultos precisam continuar pintando as transições da interface.
      backgroundThrottling: !smokeTest,
      spellcheck: false,
    },
  });
  mainWindow = window;

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedPageUrl(url, development)) event.preventDefault();
  });
  window.webContents.on('will-frame-navigate', (event) => {
    if (!event.isMainFrame || !isTrustedPageUrl(event.url, development)) event.preventDefault();
  });
  window.once('ready-to-show', () => {
    if (!smokeTest) window.show();
  });
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null;
  });

  if (development) await window.loadURL(DEVELOPMENT_ORIGIN);
  else await window.loadURL(APP_PAGE);
}

async function start(): Promise<void> {
  nativeTheme.themeSource = 'dark';
  Menu.setApplicationMenu(null);
  try {
    storage = new StorageClient(
      storageDirectory(smokeTest, app.getPath('userData'), process.env['LOCALAPPDATA']),
    );
    void storage.ready.then((result) => {
      if (!result.ok) console.error(result.error.message);
    });
  } catch {
    console.error(
      'Não foi possível iniciar o armazenamento local. Os arquivos existentes foram preservados.',
    );
  }

  const readOperations = {
    [STORAGE_CHANNELS.readSubscriptionCatalogue]: () => storage?.getSubscriptionCatalogue(),
    [STORAGE_CHANNELS.readSubscriptionCardsLayout]: () => storage?.getSubscriptionCardsLayout(),
    [STORAGE_CHANNELS.readCommitmentCardsLayout]: () => storage?.getCommitmentCardsLayout(),
    [STORAGE_CHANNELS.readCommitmentPreferences]: () => storage?.getCommitmentPreferences(),
    [STORAGE_CHANNELS.readInvoiceCardsLayout]: () => storage?.getInvoiceCardsLayout(),
    [STORAGE_CHANNELS.readExpenseChartsLayout]: () => storage?.getExpenseChartsLayout(),
    [STORAGE_CHANNELS.readExpenseAnalysisLayout]: () => storage?.getExpenseAnalysisLayout(),
    [STORAGE_CHANNELS.readExpenseTrash]: () => storage?.getExpenseTrash(),
    [STORAGE_CHANNELS.readMerchants]: () => storage?.getMerchants(),
    [STORAGE_CHANNELS.readCategories]: () => storage?.getCategories(),
    [STORAGE_CHANNELS.readCardLayout]: () => storage?.getCardLayout(),
    [STORAGE_CHANNELS.readStatementLayout]: () => storage?.getStatementLayout(),
    [STORAGE_CHANNELS.status]: () => storage?.getStatus(),
    [STORAGE_CHANNELS.readDemo]: () => storage?.getDemo(),
    [STORAGE_CHANNELS.readPreferences]: () => storage?.getPreferences(),
  };
  for (const channel of [STORAGE_CHANNELS.createSubscription, STORAGE_CHANNELS.editSubscription]) {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!trustedSender(event) || args.length !== 1)
        return failure(new StorageFailure('invalid-request'));
      try {
        const edit =
          channel === STORAGE_CHANNELS.editSubscription ? parseEditSubscription(args[0]) : null;
        const input = edit ?? parseCreateSubscription(args[0]);
        if (input.imagePng) {
          const image = nativeImage.createFromBuffer(subscriptionPng(input.imagePng));
          if (image.isEmpty()) throw new StorageFailure('invalid-request');
        }
        return (
          (edit ? storage?.editSubscription(edit) : storage?.createSubscription(input)) ??
          failure(new StorageFailure('unavailable'))
        );
      } catch {
        return failure(new StorageFailure('invalid-request'));
      }
    });
  }
  ipcMain.handle(STORAGE_CHANNELS.readSubscriptionImage, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.getSubscriptionImage(parseSubscriptionId(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch {
      return failure(new StorageFailure('invalid-request'));
    }
  });
  for (const [channel, operation] of Object.entries(readOperations)) {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!trustedSender(event) || args.length !== 0)
        return failure(new StorageFailure('invalid-request'));
      return operation() ?? failure(new StorageFailure('unavailable'));
    });
  }
  ipcMain.handle(STORAGE_CHANNELS.saveExpenseAnalysisLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveExpenseAnalysisLayout(parseExpenseAnalysisLayoutRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.saveSubscriptionCardsLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveSubscriptionCardsLayout(parseSubscriptionCardsLayoutRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.saveCommitmentCardsLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveCommitmentCardsLayout(parseCommitmentCardsLayoutRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.saveCommitmentPreferences, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveCommitmentPreferences(parseCommitmentPreferencesRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.createCommitment, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.createCommitment(parseCommitmentRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.getCommitmentSeries, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.getCommitmentSeries(parseCommitmentEditRead(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.changeCommitmentSeries, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.changeCommitmentSeries(parseSeriesChangeRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.createCommitmentSeries, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.createCommitmentSeries(parseCommitmentSeriesRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.getCommitmentEdit, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.getCommitmentEdit(parseCommitmentEditRead(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.getCommitmentPayment, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.getCommitmentPayment(parseCommitmentPaymentRead(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.getCommitmentPaymentCorrection, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.getCommitmentPaymentCorrection(parseCommitmentPaymentRead(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.correctCommitmentPayment, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.correctCommitmentPayment(parseCommitmentPaymentCorrectionRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.registerCommitmentPayment, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.registerCommitmentPayment(parseCommitmentPaymentRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.editCommitment, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.editCommitment(parseCommitmentEditRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.saveInvoiceCardsLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveInvoiceCardsLayout(parseInvoiceCardsLayoutRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.saveExpenseChartsLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveExpenseChartsLayout(parseExpenseChartsLayoutRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  for (const [channel, operation] of [
    [
      STORAGE_CHANNELS.deleteExpense,
      (value: unknown) => storage?.deleteExpense(parseExpenseLifecycleRequest(value)),
    ],
    [
      STORAGE_CHANNELS.recoverExpense,
      (value: unknown) => storage?.recoverExpense(parseExpenseLifecycleRequest(value)),
    ],
  ] as const) {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!trustedSender(event) || args.length !== 1)
        return failure(new StorageFailure('invalid-request'));
      try {
        return operation(args[0]) ?? failure(new StorageFailure('unavailable'));
      } catch (error) {
        return failure(error);
      }
    });
  }
  ipcMain.handle(STORAGE_CHANNELS.readExpenseEdit, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.getExpenseEdit(parseExpenseEditRead(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.editExpense, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.editExpense(parseExpenseEditRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.createExpense, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.createExpense(parseExpenseRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.readCategoryRules, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 0)
      return failure(new StorageFailure('invalid-request'));
    return storage?.getCategoryRules() ?? failure(new StorageFailure('unavailable'));
  });
  ipcMain.handle(STORAGE_CHANNELS.saveCategoryRule, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveCategoryRule(parseRuleRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.saveCategory, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveCategory(parseCategoryRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.classifyMovement, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.classifyMovement(parseClassificationRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.classifyMerchant, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.classifyMerchant(parseMerchantRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.savePreferences, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.savePreferences(parsePreferences(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.restoreDemo, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1 || args[0] !== 'restore-demo-data')
      return failure(new StorageFailure('invalid-request'));
    return storage?.restoreDemoData() ?? failure(new StorageFailure('unavailable'));
  });
  ipcMain.handle(STORAGE_CHANNELS.saveCardLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveCardLayout(parseLayoutRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(STORAGE_CHANNELS.restoreCardLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1 || args[0] !== 'restore-card-layout')
      return failure(new StorageFailure('invalid-request'));
    return storage?.restoreCardLayout() ?? failure(new StorageFailure('unavailable'));
  });
  ipcMain.handle(STORAGE_CHANNELS.saveStatementLayout, (event, ...args: unknown[]) => {
    if (!trustedSender(event) || args.length !== 1)
      return failure(new StorageFailure('invalid-request'));
    try {
      return (
        storage?.saveStatementLayout(parseStatementLayoutRequest(args[0])) ??
        failure(new StorageFailure('unavailable'))
      );
    } catch (error) {
      return failure(error);
    }
  });
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on('will-download', (event) => event.preventDefault());

  const policy = contentSecurityPolicy(development);
  if (development) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [policy] },
      });
    });
  }

  protocol.handle('findesk', async (request) => {
    const target = resolveAssetPath(request.url, join(app.getAppPath(), 'dist/renderer/browser'));
    if (!target || request.method !== 'GET')
      return new Response('Acesso recusado', { status: 403 });

    try {
      const file = await net.fetch(pathToFileURL(target).href);
      const headers = new Headers(file.headers);
      headers.set('Content-Security-Policy', policy);
      return new Response(file.body, { status: file.status, headers });
    } catch {
      return new Response('Arquivo não encontrado', { status: 404 });
    }
  });

  ipcMain.handle(RUNTIME_INFO_CHANNEL, (event, ...args: unknown[]): DesktopRuntimeInfo => {
    if (!trustedSender(event) || args.length !== 0) {
      throw new Error('Solicitação não autorizada');
    }

    return { appVersion: app.getVersion(), platform: process.platform };
  });

  await createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow().catch(() => app.exit(1));
    }
  });
}

app
  .whenReady()
  .then(start)
  .catch(() => {
    console.error(
      'Não foi possível iniciar o FinDesk. Confira o build e a porta de desenvolvimento.',
    );
    app.exit(1);
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

let closingStorage = false;
app.on('before-quit', (event) => {
  if (!storage || closingStorage) return;
  event.preventDefault();
  closingStorage = true;
  void storage.close().finally(() => app.quit());
});
