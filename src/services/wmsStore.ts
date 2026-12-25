import {
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_CATEGORIES,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PREFIXES,
  ROLE_DEFAULT_PERMISSIONS,
} from './defaults';
import type {
  ActivityLogEntry,
  CashBankAccount,
  Company,
  CompanyBackupPayload,
  DispatchExpense,
  DispatchItem,
  DispatchReceipt,
  InwardExpense,
  InwardItem,
  InwardReceipt,
  InvitationLink,
  ItemMaster,
  ModuleKey,
  PageSecurityRule,
  Party,
  PartyLedgerEntry,
  PaymentReceipt,
  SaaSUser,
  StockAdjustment,
  StockLot,
  StockTransfer,
  StorageBillingRecord,
  StorageChargeMethod,
  Subscription,
  SubscriptionPlan,
  Supplier,
  UserPermissions,
  UserRole,
  Warehouse,
  WarehouseLocation,
  WMSDatabase,
  IncomeExpenseEntry,
} from '../types/wms';
import { computePayloadChecksum, generateSecureToken, hashPassword, verifyPassword } from '../utils/crypto';
import { createId, daysBetweenInclusive, nextSequentialCode, todayIsoDate } from '../utils/formatters';
import { isCloudMode } from './supabaseClient';

const STORAGE_KEY = 'vault_wms_database_v1';

export function createEmptyDatabase(): WMSDatabase {
  return {
    schemaVersion: 1,
    companies: [],
    subscriptions: [],
    invitationLinks: [],
    users: [],
    warehouses: [],
    warehouseLocations: [],
    parties: [],
    suppliers: [],
    itemsMaster: [],
    cashBankAccounts: [],
    storageRateRules: [],
    inwardReceipts: [],
    inwardItems: [],
    inwardExpenses: [],
    stockLots: [],
    dispatchReceipts: [],
    dispatchItems: [],
    dispatchExpenses: [],
    stockTransfers: [],
    stockAdjustments: [],
    partyLedgerEntries: [],
    paymentReceipts: [],
    storageBillingRecords: [],
    incomeExpenseEntries: [],
    pageSecurityRules: [],
    activityLogs: [],
  };
}

export async function initializeDatabase(): Promise<WMSDatabase> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WMSDatabase;
      if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Corrupted local store falls through to clean bootstrap
  }

  const db = createEmptyDatabase();
  const now = new Date().toISOString();

  // 1. Bootstrap Super Admin (SaaS owner)
  const superAdminPass = await hashPassword('Admin@1234');
  const superAdmin: SaaSUser = {
    id: createId(),
    companyId: null,
    username: 'superadmin',
    fullName: 'Platform Super Admin',
    email: 'superadmin@vaultwms.io',
    phone: '+92-300-0000000',
    passwordHash: superAdminPass.hash,
    passwordSalt: superAdminPass.salt,
    role: 'super_admin',
    permissions: DEFAULT_ADMIN_PERMISSIONS,
    isActive: true,
    createdAt: now,
  };
  db.users.push(superAdmin);

  // 2. Bootstrap initial primary Company workspace (empty operational tables ready for real data)
  const defaultCompanyId = createId();
  const defaultCompany: Company = {
    id: defaultCompanyId,
    companyCode: 'COMP-0001',
    name: 'Prime Bonded Logistics & Storage',
    address: 'Plot 14, Industrial & Port Logistics Zone',
    city: 'Karachi',
    country: 'Pakistan',
    phone: '+92-21-35001122',
    email: 'operations@primelogistics.pk',
    currency: 'PKR',
    dateFormat: 'YYYY-MM-DD',
    defaultLanguage: 'en',
    status: 'active',
    allowAdditionalUsers: true,
    maxUsers: 10,
    receiptPrefixes: { ...DEFAULT_PREFIXES },
    categories: {
      itemCategories: [...DEFAULT_CATEGORIES.itemCategories],
      units: [...DEFAULT_CATEGORIES.units],
      inwardExpenseCategories: [...DEFAULT_CATEGORIES.inwardExpenseCategories],
      outwardExpenseCategories: [...DEFAULT_CATEGORIES.outwardExpenseCategories],
      incomeCategories: [...DEFAULT_CATEGORIES.incomeCategories],
      businessExpenseCategories: [...DEFAULT_CATEGORIES.businessExpenseCategories],
      paymentMethods: [...DEFAULT_CATEGORIES.paymentMethods],
    },
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
    createdAt: now,
    updatedAt: now,
  };
  db.companies.push(defaultCompany);

  const expiry = new Date();
  expiry.setFullYear(expiry.getFullYear() + 1);
  db.subscriptions.push({
    id: createId(),
    companyId: defaultCompanyId,
    planName: 'yearly',
    amount: 1200,
    currency: 'USD',
    status: 'active',
    isEnabled: true,
    startDate: todayIsoDate(),
    expiryDate: expiry.toISOString().slice(0, 10),
    notes: 'Primary enterprise tenant subscription',
    createdAt: now,
  });

  const companyAdminPass = await hashPassword('Admin@1234');
  db.users.push({
    id: createId(),
    companyId: defaultCompanyId,
    username: 'admin',
    fullName: 'Company Administrator',
    email: 'admin@primelogistics.pk',
    phone: '+92-300-1112233',
    passwordHash: companyAdminPass.hash,
    passwordSalt: companyAdminPass.salt,
    role: 'company_admin',
    permissions: DEFAULT_ADMIN_PERMISSIONS,
    isActive: true,
    createdAt: now,
  });

  // Default Cash in Hand account so payments work right away
  db.cashBankAccounts.push({
    id: createId(),
    companyId: defaultCompanyId,
    name: 'Cash in Hand (Main Counter)',
    accountType: 'cash',
    accountNumber: 'CASH-001',
    openingBalance: 0,
    currentBalance: 0,
    isActive: true,
  });

  saveDatabase(db);
  return db;
}

export function saveDatabase(db: WMSDatabase): void {
  if (isCloudMode()) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function appendActivity(
  db: WMSDatabase,
  user: Pick<SaaSUser, 'id' | 'username' | 'role' | 'companyId'>,
  module: string,
  action: string,
  details: string,
  overrideCompanyId?: string | null
): WMSDatabase {
  const entry: ActivityLogEntry = {
    id: createId(),
    companyId: overrideCompanyId !== undefined ? overrideCompanyId : user.companyId,
    userId: user.id,
    username: user.username,
    userRole: user.role,
    module,
    action,
    details,
    createdAt: new Date().toISOString(),
  };
  return {
    ...db,
    activityLogs: [entry, ...db.activityLogs].slice(0, 5000),
  };
}

export function getCompanySubscriptionStatus(db: WMSDatabase, companyId: string): {
  company: Company | undefined;
  subscription: Subscription | undefined;
  isAllowed: boolean;
  reason?: string;
} {
  const company = db.companies.find((c) => c.id === companyId);
  if (!company) {
    return { company: undefined, subscription: undefined, isAllowed: false, reason: 'Company not found' };
  }
  if (company.status !== 'active') {
    return { company, subscription: undefined, isAllowed: false, reason: `Company status is ${company.status}` };
  }
  const subs = db.subscriptions
    .filter((s) => s.companyId === companyId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = subs[0];
  if (!latest) {
    return { company, subscription: undefined, isAllowed: false, reason: 'No active subscription found' };
  }
  if (!latest.isEnabled || latest.status === 'inactive' || latest.status === 'suspended') {
    return { company, subscription: latest, isAllowed: false, reason: `Subscription is ${latest.status}` };
  }
  const today = todayIsoDate();
  if (latest.expiryDate < today || latest.status === 'expired') {
    return { company, subscription: latest, isAllowed: false, reason: 'Subscription expired' };
  }
  return { company, subscription: latest, isAllowed: true };
}

export async function authenticateUser(
  db: WMSDatabase,
  identifier: string,
  password: string
): Promise<{ ok: true; user: SaaSUser; db: WMSDatabase } | { ok: false; errorKey: string }> {
  const normalized = identifier.trim().toLowerCase();
  const user = db.users.find(
    (u) => u.username.toLowerCase() === normalized || u.email.toLowerCase() === normalized
  );
  if (!user) return { ok: false, errorKey: 'invalidCredentials' };
  const valid = await verifyPassword(password, user.passwordHash, user.passwordSalt);
  if (!valid) return { ok: false, errorKey: 'invalidCredentials' };
  if (!user.isActive) return { ok: false, errorKey: 'accountInactive' };

  if (user.role !== 'super_admin' && user.companyId) {
    const subCheck = getCompanySubscriptionStatus(db, user.companyId);
    if (!subCheck.isAllowed) {
      return { ok: false, errorKey: 'subscriptionBlocked' };
    }
  }

  const updatedUser: SaaSUser = { ...user, lastLoginAt: new Date().toISOString() };
  let nextDb: WMSDatabase = {
    ...db,
    users: db.users.map((u) => (u.id === user.id ? updatedUser : u)),
  };
  nextDb = appendActivity(nextDb, updatedUser, 'Auth', 'LOGIN', `User ${updatedUser.username} signed in.`);
  saveDatabase(nextDb);
  return { ok: true, user: updatedUser, db: nextDb };
}

// ============================================================================
// WAREHOUSE & LOCATION CRUD
// ============================================================================

export function createWarehouse(
  db: WMSDatabase,
  actor: SaaSUser,
  companyId: string,
  input: Omit<Warehouse, 'id' | 'companyId' | 'createdAt'>
): WMSDatabase {
  const exists = db.warehouses.some(
    (w) => w.companyId === companyId && w.code.trim().toLowerCase() === input.code.trim().toLowerCase()
  );
  if (exists) throw new Error(`Warehouse code "${input.code}" already exists.`);

  const warehouse: Warehouse = {
    ...input,
    id: createId(),
    companyId,
    createdAt: new Date().toISOString(),
  };
  let next = { ...db, warehouses: [...db.warehouses, warehouse] };
  next = appendActivity(next, actor, 'Warehouses', 'CREATE', `Created warehouse ${warehouse.code} - ${warehouse.name}`);
  saveDatabase(next);
  return next;
}

export function createWarehouseLocation(
  db: WMSDatabase,
  actor: SaaSUser,
  companyId: string,
  input: Omit<WarehouseLocation, 'id' | 'companyId'>
): WMSDatabase {
  const exists = db.warehouseLocations.some(
    (l) =>
      l.warehouseId === input.warehouseId &&
      l.code.trim().toLowerCase() === input.code.trim().toLowerCase()
  );
  if (exists) throw new Error(`Location code "${input.code}" already exists in this warehouse.`);

  const loc: WarehouseLocation = { ...input, id: createId(), companyId };
  let next = { ...db, warehouseLocations: [...db.warehouseLocations, loc] };
  next = appendActivity(next, actor, 'Warehouses', 'CREATE_LOCATION', `Added ${loc.locationType} ${loc.code} (${loc.name})`);
  saveDatabase(next);
  return next;
}

// ============================================================================
// PARTY & SUPPLIER CRUD
// ============================================================================

export function createParty(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  input: Omit<Party, 'id' | 'companyId' | 'partyCode' | 'createdAt'>
): WMSDatabase {
  const existingCodes = db.parties.filter((p) => p.companyId === company.id).map((p) => p.partyCode);
  const partyCode = nextSequentialCode(company.receiptPrefixes.party || 'PTY', existingCodes, false);
  const now = new Date().toISOString();
  const party: Party = {
    ...input,
    id: createId(),
    companyId: company.id,
    partyCode,
    createdAt: now,
  };
  let next: WMSDatabase = { ...db, parties: [...db.parties, party] };

  if (party.openingBalance !== 0) {
    const ledgerEntry: PartyLedgerEntry = {
      id: createId(),
      companyId: company.id,
      partyId: party.id,
      entryDate: now,
      receiptNumber: partyCode,
      transactionType: 'opening_balance',
      description: `Opening balance for ${party.name}`,
      debit: party.openingBalance > 0 ? party.openingBalance : 0,
      credit: party.openingBalance < 0 ? Math.abs(party.openingBalance) : 0,
      createdBy: actor.username,
      createdAt: now,
    };
    next = { ...next, partyLedgerEntries: [...next.partyLedgerEntries, ledgerEntry] };
  }

  next = appendActivity(next, actor, 'Parties', 'CREATE', `Created party ${party.partyCode} - ${party.name}`);
  saveDatabase(next);
  return next;
}

export function createSupplier(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  input: Omit<Supplier, 'id' | 'companyId' | 'supplierCode' | 'createdAt'>
): WMSDatabase {
  const existingCodes = db.suppliers.filter((s) => s.companyId === company.id).map((s) => s.supplierCode);
  const supplierCode = nextSequentialCode(company.receiptPrefixes.supplier || 'SUP', existingCodes, false);
  const supplier: Supplier = {
    ...input,
    id: createId(),
    companyId: company.id,
    supplierCode,
    createdAt: new Date().toISOString(),
  };
  let next = { ...db, suppliers: [...db.suppliers, supplier] };
  next = appendActivity(next, actor, 'Suppliers', 'CREATE', `Created supplier ${supplier.supplierCode} - ${supplier.name}`);
  saveDatabase(next);
  return next;
}

// ============================================================================
// CONTAINER INWARD + ITEMS + UNLOADING EXPENSES
// ============================================================================

export interface InwardItemDraft {
  itemName: string;
  itemCode: string;
  description: string;
  quantity: number;
  unit: string;
  supplierId?: string;
  warehouseId: string;
  locationId?: string;
  chargeType?: 'per_unit' | 'fixed';
  referenceRate: number;
}

export interface InwardExpenseDraft {
  expenseName: string;
  category: string;
  amount: number;
  description: string;
  allocationMethod: 'overall' | 'specific_item' | 'distributed';
  relatedItemIndex?: number;
  billableToParty: boolean;
}

export function createInwardReceipt(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    receivedAt: string;
    partyId: string;
    supplierId?: string;
    vehicleNumber: string;
    containerNumber: string;
    driverName: string;
    driverMobile: string;
    transportCompany: string;
    primaryWarehouseId: string;
    remarks: string;
    overallContainerCharge?: number;
    items: InwardItemDraft[];
    expenses: InwardExpenseDraft[];
  }
): { db: WMSDatabase; receipt: InwardReceipt } {
  if (!payload.partyId) throw new Error('Party is required.');
  if (!payload.primaryWarehouseId) throw new Error('Primary warehouse is required.');
  if (payload.items.length === 0) throw new Error('At least one item is required.');

  for (const item of payload.items) {
    if (!item.itemName.trim() || item.quantity <= 0 || !item.warehouseId) {
      throw new Error('Every inward item must have a name, quantity > 0, and assigned warehouse.');
    }
  }

  const existingReceipts = db.inwardReceipts
    .filter((r) => r.companyId === company.id)
    .map((r) => r.receiptNumber);
  const receiptNumber = nextSequentialCode(company.receiptPrefixes.inward || 'INW', existingReceipts);
  const receiptId = createId();
  const now = new Date().toISOString();

  const totalQty = payload.items.reduce((sum, item) => sum + Number(item.quantity), 0);

  // Build InwardItems first so we have their IDs for expense allocation & line service charges
  const inwardItems: InwardItem[] = payload.items.map((draft, idx) => {
    const qty = Number(draft.quantity);
    const rate = Math.max(0, Number(draft.referenceRate) || 0);
    const chargeType: 'per_unit' | 'fixed' = draft.chargeType === 'fixed' ? 'fixed' : 'per_unit';
    const serviceCharge =
      chargeType === 'fixed'
        ? Math.round(rate * 100) / 100
        : Math.round(qty * rate * 100) / 100;

    return {
      id: createId(),
      companyId: company.id,
      inwardReceiptId: receiptId,
      itemName: draft.itemName.trim(),
      itemCode: draft.itemCode.trim() || `ITM-${String(idx + 1).padStart(3, '0')}`,
      description: draft.description.trim(),
      quantity: qty,
      unit: draft.unit,
      supplierId: draft.supplierId || payload.supplierId,
      warehouseId: draft.warehouseId,
      locationId: draft.locationId || undefined,
      chargeType,
      referenceRate: rate,
      serviceCharge,
      allocatedExpense: 0,
      perUnitExpense: 0,
    };
  });

  // Allocate expenses to items
  const inwardExpenses: InwardExpense[] = payload.expenses
    .filter((e) => e.expenseName.trim() && Number(e.amount) > 0)
    .map((exp) => {
      const targetItem =
        exp.allocationMethod === 'specific_item' && exp.relatedItemIndex !== undefined
          ? inwardItems[exp.relatedItemIndex]
          : undefined;

      const amt = Number(exp.amount);
      if (targetItem) {
        targetItem.allocatedExpense += amt;
      } else if (totalQty > 0) {
        // 'overall' or 'distributed' spreads proportionally by quantity for per-carton cost visibility
        for (const item of inwardItems) {
          item.allocatedExpense += (amt * item.quantity) / totalQty;
        }
      }

      return {
        id: createId(),
        companyId: company.id,
        inwardReceiptId: receiptId,
        expenseName: exp.expenseName.trim(),
        category: exp.category,
        amount: amt,
        description: exp.description.trim(),
        allocationMethod: exp.allocationMethod,
        relatedInwardItemId: targetItem?.id,
        billableToParty: exp.billableToParty,
      };
    });

  for (const item of inwardItems) {
    item.allocatedExpense = Math.round(item.allocatedExpense * 100) / 100;
    item.perUnitExpense = item.quantity > 0 ? Math.round((item.allocatedExpense / item.quantity) * 10000) / 10000 : 0;
  }

  const overallContainerCharge = Math.max(0, Number(payload.overallContainerCharge) || 0);
  const itemsServiceTotal = inwardItems.reduce((sum, i) => sum + (i.serviceCharge ?? 0), 0);
  const totalServiceCharges = Math.round((itemsServiceTotal + overallContainerCharge) * 100) / 100;
  const totalExpenses = inwardExpenses.reduce((sum, e) => sum + e.amount, 0);
  const billableTotal = inwardExpenses.filter((e) => e.billableToParty).reduce((sum, e) => sum + e.amount, 0);
  const totalPartyBill = Math.round((totalServiceCharges + billableTotal) * 100) / 100;

  const receipt: InwardReceipt = {
    id: receiptId,
    companyId: company.id,
    receiptNumber,
    receivedAt: payload.receivedAt,
    partyId: payload.partyId,
    supplierId: payload.supplierId || undefined,
    vehicleNumber: payload.vehicleNumber.trim().toUpperCase(),
    containerNumber: payload.containerNumber.trim().toUpperCase(),
    driverName: payload.driverName.trim(),
    driverMobile: payload.driverMobile.trim(),
    transportCompany: payload.transportCompany.trim(),
    primaryWarehouseId: payload.primaryWarehouseId,
    remarks: payload.remarks.trim(),
    totalQuantity: totalQty,
    overallContainerCharge,
    totalServiceCharges,
    totalExpenses,
    totalPartyBill,
    status: 'approved',
    createdBy: actor.username,
    createdAt: now,
  };

  // Create live StockLots per item
  const newLots: StockLot[] = inwardItems.map((item) => ({
    id: createId(),
    companyId: company.id,
    inwardReceiptId: receiptId,
    inwardReceiptNumber: receiptNumber,
    inwardItemId: item.id,
    partyId: payload.partyId,
    supplierId: item.supplierId,
    containerNumber: receipt.containerNumber,
    itemCode: item.itemCode,
    itemName: item.itemName,
    unit: item.unit,
    warehouseId: item.warehouseId,
    locationId: item.locationId,
    receivedQty: item.quantity,
    dispatchedQty: 0,
    returnedQty: 0,
    damagedQty: 0,
    missingQty: 0,
    availableQty: item.quantity,
    receivedAt: payload.receivedAt,
    barcode: `${receiptNumber}-${item.itemCode}`,
  }));

  // Ensure ItemsMaster auto-registers new item codes cleanly
  const newMasterItems: ItemMaster[] = [];
  for (const item of inwardItems) {
    const existsInMaster =
      db.itemsMaster.some((m) => m.companyId === company.id && m.itemCode === item.itemCode) ||
      newMasterItems.some((m) => m.itemCode === item.itemCode);
    if (!existsInMaster) {
      newMasterItems.push({
        id: createId(),
        companyId: company.id,
        itemCode: item.itemCode,
        name: item.itemName,
        category: 'General',
        defaultUnit: item.unit,
        barcode: item.itemCode,
        description: item.description,
        isActive: true,
      });
    }
  }

  let next: WMSDatabase = {
    ...db,
    inwardReceipts: [receipt, ...db.inwardReceipts],
    inwardItems: [...db.inwardItems, ...inwardItems],
    inwardExpenses: [...db.inwardExpenses, ...inwardExpenses],
    stockLots: [...db.stockLots, ...newLots],
    itemsMaster: [...db.itemsMaster, ...newMasterItems],
  };

  // Post item/container service charges to Party Ledger + Warehouse Service Income
  if (totalServiceCharges > 0) {
    const parts: string[] = [];
    if (itemsServiceTotal > 0) parts.push(`Item charges: ${itemsServiceTotal.toFixed(2)}`);
    if (overallContainerCharge > 0) parts.push(`Overall container: ${overallContainerCharge.toFixed(2)}`);

    const serviceLedgerEntry: PartyLedgerEntry = {
      id: createId(),
      companyId: company.id,
      partyId: payload.partyId,
      entryDate: payload.receivedAt,
      receiptNumber,
      transactionType: 'other_service_charges',
      referenceId: receiptId,
      description: `Inward handling / container charges (${receipt.containerNumber}) — ${parts.join(', ')}`,
      debit: totalServiceCharges,
      credit: 0,
      createdBy: actor.username,
      createdAt: now,
    };

    const serviceIncomeEntry: IncomeExpenseEntry = {
      id: createId(),
      companyId: company.id,
      entryDate: payload.receivedAt,
      entryType: 'income',
      category: 'Handling Charges',
      amount: totalServiceCharges,
      description: `Billed inward container/item charges (${receiptNumber} / ${receipt.containerNumber})`,
      referenceNumber: receiptNumber,
      isAutoBilledService: true,
      createdBy: actor.username,
      createdAt: now,
    };

    next = {
      ...next,
      partyLedgerEntries: [...next.partyLedgerEntries, serviceLedgerEntry],
      incomeExpenseEntries: [...next.incomeExpenseEntries, serviceIncomeEntry],
    };
  }

  // Post billable inward expenses to Party Ledger + Warehouse Service Income (accrual accounting rule #1)
  if (billableTotal > 0) {
    const ledgerEntry: PartyLedgerEntry = {
      id: createId(),
      companyId: company.id,
      partyId: payload.partyId,
      entryDate: payload.receivedAt,
      receiptNumber,
      transactionType: 'inward_charges',
      referenceId: receiptId,
      description: `Inward unloading charges (${receipt.containerNumber}) — ${inwardExpenses
        .filter((e) => e.billableToParty)
        .map((e) => e.expenseName)
        .join(', ')}`,
      debit: billableTotal,
      credit: 0,
      createdBy: actor.username,
      createdAt: now,
    };

    const incomeEntry: IncomeExpenseEntry = {
      id: createId(),
      companyId: company.id,
      entryDate: payload.receivedAt,
      entryType: 'income',
      category: 'Unloading Charges',
      amount: billableTotal,
      description: `Billed inward unloading charges (${receiptNumber} / ${receipt.containerNumber})`,
      referenceNumber: receiptNumber,
      isAutoBilledService: true,
      createdBy: actor.username,
      createdAt: now,
    };

    next = {
      ...next,
      partyLedgerEntries: [...next.partyLedgerEntries, ledgerEntry],
      incomeExpenseEntries: [...next.incomeExpenseEntries, incomeEntry],
    };
  }

  next = appendActivity(
    next,
    actor,
    'Inward',
    'CREATE_INWARD',
    `Created inward receipt ${receiptNumber} (Container ${receipt.containerNumber}, Qty ${totalQty}, Charges ${totalServiceCharges}, Expenses ${totalExpenses}, Party Bill ${totalPartyBill})`
  );
  saveDatabase(next);
  return { db: next, receipt };
}

// ============================================================================
// GOODS DISPATCH / OUTWARD + LOADING EXPENSES
// ============================================================================

export interface DispatchItemDraft {
  stockLotId: string;
  dispatchQty: number;
}

export interface DispatchExpenseDraft {
  expenseName: string;
  category: string;
  amount: number;
  description: string;
  relatedItemName?: string;
  billableToParty: boolean;
}

export function createDispatchReceipt(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    dispatchedAt: string;
    partyId: string;
    inwardReceiptId: string;
    warehouseId: string;
    vehicleNumber: string;
    driverName: string;
    driverMobile: string;
    remarks: string;
    items: DispatchItemDraft[];
    expenses: DispatchExpenseDraft[];
  }
): { db: WMSDatabase; receipt: DispatchReceipt } {
  const inward = db.inwardReceipts.find((r) => r.id === payload.inwardReceiptId && r.companyId === company.id);
  if (!inward) throw new Error('Original inward receipt not found.');

  const activeItems = payload.items.filter((i) => Number(i.dispatchQty) > 0);
  if (activeItems.length === 0) throw new Error('Enter dispatch quantity > 0 for at least one item.');

  // Atomic negative-stock protection check
  const lotUpdates = new Map<string, StockLot>();
  for (const item of activeItems) {
    const lot = db.stockLots.find((l) => l.id === item.stockLotId && l.companyId === company.id);
    if (!lot) throw new Error('Stock lot not found.');
    if (Number(item.dispatchQty) > lot.availableQty) {
      throw new Error(
        `Insufficient stock for ${lot.itemName} (${lot.containerNumber}): available ${lot.availableQty}, requested ${item.dispatchQty}.`
      );
    }
    const qty = Number(item.dispatchQty);
    lotUpdates.set(lot.id, {
      ...lot,
      dispatchedQty: lot.dispatchedQty + qty,
      availableQty: Math.round((lot.availableQty - qty) * 1000) / 1000,
    });
  }

  const existingDispatches = db.dispatchReceipts
    .filter((d) => d.companyId === company.id)
    .map((d) => d.receiptNumber);
  const receiptNumber = nextSequentialCode(company.receiptPrefixes.dispatch || 'DSP', existingDispatches);
  const dispatchId = createId();
  const now = new Date().toISOString();

  const dispatchItems: DispatchItem[] = activeItems.map((item) => {
    const updatedLot = lotUpdates.get(item.stockLotId)!;
    return {
      id: createId(),
      companyId: company.id,
      dispatchReceiptId: dispatchId,
      stockLotId: updatedLot.id,
      itemCode: updatedLot.itemCode,
      itemName: updatedLot.itemName,
      unit: updatedLot.unit,
      dispatchQty: Number(item.dispatchQty),
      remainingAfterDispatch: updatedLot.availableQty,
    };
  });

  const dispatchExpenses: DispatchExpense[] = payload.expenses
    .filter((e) => e.expenseName.trim() && Number(e.amount) > 0)
    .map((e) => ({
      id: createId(),
      companyId: company.id,
      dispatchReceiptId: dispatchId,
      expenseName: e.expenseName.trim(),
      category: e.category,
      amount: Number(e.amount),
      description: e.description.trim(),
      relatedItemName: e.relatedItemName,
      billableToParty: e.billableToParty,
    }));

  const totalDispatchedQty = dispatchItems.reduce((sum, i) => sum + i.dispatchQty, 0);
  const totalExpenses = dispatchExpenses.reduce((sum, e) => sum + e.amount, 0);
  const billableTotal = dispatchExpenses.filter((e) => e.billableToParty).reduce((sum, e) => sum + e.amount, 0);

  const receipt: DispatchReceipt = {
    id: dispatchId,
    companyId: company.id,
    receiptNumber,
    dispatchedAt: payload.dispatchedAt,
    partyId: payload.partyId,
    inwardReceiptId: inward.id,
    inwardReceiptNumber: inward.receiptNumber,
    containerNumber: inward.containerNumber,
    warehouseId: payload.warehouseId,
    vehicleNumber: payload.vehicleNumber.trim().toUpperCase(),
    driverName: payload.driverName.trim(),
    driverMobile: payload.driverMobile.trim(),
    remarks: payload.remarks.trim(),
    totalDispatchedQty,
    totalExpenses,
    status: 'approved',
    createdBy: actor.username,
    createdAt: now,
  };

  let next: WMSDatabase = {
    ...db,
    stockLots: db.stockLots.map((l) => lotUpdates.get(l.id) ?? l),
    dispatchReceipts: [receipt, ...db.dispatchReceipts],
    dispatchItems: [...db.dispatchItems, ...dispatchItems],
    dispatchExpenses: [...db.dispatchExpenses, ...dispatchExpenses],
  };

  if (billableTotal > 0) {
    const ledgerEntry: PartyLedgerEntry = {
      id: createId(),
      companyId: company.id,
      partyId: payload.partyId,
      entryDate: payload.dispatchedAt,
      receiptNumber,
      transactionType: 'outward_charges',
      referenceId: dispatchId,
      description: `Outward loading charges (${inward.containerNumber}) — ${dispatchExpenses
        .filter((e) => e.billableToParty)
        .map((e) => e.expenseName)
        .join(', ')}`,
      debit: billableTotal,
      credit: 0,
      createdBy: actor.username,
      createdAt: now,
    };

    const incomeEntry: IncomeExpenseEntry = {
      id: createId(),
      companyId: company.id,
      entryDate: payload.dispatchedAt,
      entryType: 'income',
      category: 'Loading Charges',
      amount: billableTotal,
      description: `Billed outward loading charges (${receiptNumber} / ${inward.containerNumber})`,
      referenceNumber: receiptNumber,
      isAutoBilledService: true,
      createdBy: actor.username,
      createdAt: now,
    };

    next = {
      ...next,
      partyLedgerEntries: [...next.partyLedgerEntries, ledgerEntry],
      incomeExpenseEntries: [...next.incomeExpenseEntries, incomeEntry],
    };
  }

  next = appendActivity(
    next,
    actor,
    'Dispatch',
    'CREATE_DISPATCH',
    `Dispatched ${totalDispatchedQty} units via ${receiptNumber} (Container ${inward.containerNumber}, Expenses ${totalExpenses})`
  );
  saveDatabase(next);
  return { db: next, receipt };
}

// ============================================================================
// STOCK TRANSFERS & ADJUSTMENTS
// ============================================================================

export function executeStockTransfer(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    transferredAt: string;
    sourceLotId: string;
    toWarehouseId: string;
    toLocationId?: string;
    quantity: number;
    remarks: string;
  }
): WMSDatabase {
  const source = db.stockLots.find((l) => l.id === payload.sourceLotId && l.companyId === company.id);
  if (!source) throw new Error('Source stock lot not found.');
  const qty = Number(payload.quantity);
  if (qty <= 0 || qty > source.availableQty) {
    throw new Error(`Invalid transfer quantity. Available stock is ${source.availableQty}.`);
  }
  if (source.warehouseId === payload.toWarehouseId && (source.locationId ?? '') === (payload.toLocationId ?? '')) {
    throw new Error('Destination warehouse/location must differ from source.');
  }

  const existingTransfers = db.stockTransfers
    .filter((t) => t.companyId === company.id)
    .map((t) => t.transferNumber);
  const transferNumber = nextSequentialCode(company.receiptPrefixes.transfer || 'TRF', existingTransfers);

  const updatedSource: StockLot = {
    ...source,
    receivedQty: Math.round((source.receivedQty - qty) * 1000) / 1000,
    availableQty: Math.round((source.availableQty - qty) * 1000) / 1000,
  };

  // Check if target lot already exists for same inwardItem + warehouse + location
  const existingTarget = db.stockLots.find(
    (l) =>
      l.companyId === company.id &&
      l.inwardItemId === source.inwardItemId &&
      l.warehouseId === payload.toWarehouseId &&
      (l.locationId ?? '') === (payload.toLocationId ?? '')
  );

  let targetLotId: string;
  let updatedLots = db.stockLots.map((l) => (l.id === source.id ? updatedSource : l));

  if (existingTarget) {
    targetLotId = existingTarget.id;
    updatedLots = updatedLots.map((l) =>
      l.id === existingTarget.id
        ? { ...l, receivedQty: l.receivedQty + qty, availableQty: l.availableQty + qty }
        : l
    );
  } else {
    targetLotId = createId();
    const newLot: StockLot = {
      ...source,
      id: targetLotId,
      warehouseId: payload.toWarehouseId,
      locationId: payload.toLocationId || undefined,
      receivedQty: qty,
      dispatchedQty: 0,
      returnedQty: 0,
      damagedQty: 0,
      missingQty: 0,
      availableQty: qty,
      barcode: `${source.inwardReceiptNumber}-${source.itemCode}-${transferNumber}`,
    };
    updatedLots = [...updatedLots, newLot];
  }

  const transfer: StockTransfer = {
    id: createId(),
    companyId: company.id,
    transferNumber,
    transferredAt: payload.transferredAt,
    sourceLotId: source.id,
    targetLotId,
    partyId: source.partyId,
    itemCode: source.itemCode,
    itemName: source.itemName,
    unit: source.unit,
    fromWarehouseId: source.warehouseId,
    fromLocationId: source.locationId,
    toWarehouseId: payload.toWarehouseId,
    toLocationId: payload.toLocationId || undefined,
    quantity: qty,
    remarks: payload.remarks.trim(),
    createdBy: actor.username,
  };

  let next: WMSDatabase = {
    ...db,
    stockLots: updatedLots,
    stockTransfers: [transfer, ...db.stockTransfers],
  };
  next = appendActivity(
    next,
    actor,
    'Transfers',
    'STOCK_TRANSFER',
    `Transferred ${qty} ${source.unit} of ${source.itemName} via ${transferNumber}`
  );
  saveDatabase(next);
  return next;
}

export function createStockAdjustment(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    adjustedAt: string;
    stockLotId: string;
    adjustmentType: 'return' | 'damaged' | 'missing' | 'adjustment';
    quantity: number;
    reason: string;
    attachmentNote: string;
    direction?: 'increase' | 'decrease';
  }
): WMSDatabase {
  const lot = db.stockLots.find((l) => l.id === payload.stockLotId && l.companyId === company.id);
  if (!lot) throw new Error('Stock lot not found.');
  const qty = Number(payload.quantity);
  if (qty <= 0) throw new Error('Quantity must be greater than zero.');

  let updatedLot = { ...lot };
  if (payload.adjustmentType === 'return') {
    updatedLot.returnedQty += qty;
    updatedLot.availableQty += qty;
  } else if (payload.adjustmentType === 'damaged') {
    if (qty > lot.availableQty) throw new Error(`Damaged quantity exceeds available stock (${lot.availableQty}).`);
    updatedLot.damagedQty += qty;
    updatedLot.availableQty -= qty;
  } else if (payload.adjustmentType === 'missing') {
    if (qty > lot.availableQty) throw new Error(`Missing quantity exceeds available stock (${lot.availableQty}).`);
    updatedLot.missingQty += qty;
    updatedLot.availableQty -= qty;
  } else {
    if (payload.direction === 'decrease') {
      if (qty > lot.availableQty) throw new Error(`Adjustment exceeds available stock (${lot.availableQty}).`);
      updatedLot.availableQty -= qty;
    } else {
      updatedLot.availableQty += qty;
    }
  }

  const existingAdj = db.stockAdjustments
    .filter((a) => a.companyId === company.id)
    .map((a) => a.adjustmentNumber);
  const adjustmentNumber = nextSequentialCode(company.receiptPrefixes.adjustment || 'ADJ', existingAdj);

  const adj: StockAdjustment = {
    id: createId(),
    companyId: company.id,
    adjustmentNumber,
    adjustedAt: payload.adjustedAt,
    stockLotId: lot.id,
    partyId: lot.partyId,
    itemCode: lot.itemCode,
    itemName: lot.itemName,
    unit: lot.unit,
    adjustmentType: payload.adjustmentType,
    quantity: qty,
    reason: payload.reason.trim(),
    attachmentNote: payload.attachmentNote.trim(),
    authorizedBy: actor.username,
    createdAt: new Date().toISOString(),
  };

  let next: WMSDatabase = {
    ...db,
    stockLots: db.stockLots.map((l) => (l.id === lot.id ? updatedLot : l)),
    stockAdjustments: [adj, ...db.stockAdjustments],
  };
  next = appendActivity(
    next,
    actor,
    'Adjustments',
    `STOCK_${payload.adjustmentType.toUpperCase()}`,
    `${adjustmentNumber}: ${payload.adjustmentType} of ${qty} ${lot.unit} (${lot.itemName}) — ${payload.reason}`
  );
  saveDatabase(next);
  return next;
}

// ============================================================================
// PAYMENT COLLECTION, STORAGE BILLING & INCOME/EXPENSE
// ============================================================================

export function recordPaymentReceipt(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    partyId: string;
    paymentDate: string;
    amount: number;
    paymentMethod: 'cash' | 'bank_transfer' | 'cheque' | 'other';
    accountId: string;
    transactionReference: string;
    remarks: string;
  }
): { db: WMSDatabase; payment: PaymentReceipt } {
  const amt = Number(payload.amount);
  if (amt <= 0) throw new Error('Payment amount must be greater than zero.');
  const account = db.cashBankAccounts.find((a) => a.id === payload.accountId && a.companyId === company.id);
  if (!account) throw new Error('Select a valid Cash or Bank account.');

  const existingPayments = db.paymentReceipts
    .filter((p) => p.companyId === company.id)
    .map((p) => p.receiptNumber);
  const receiptNumber = nextSequentialCode(company.receiptPrefixes.payment || 'PAY', existingPayments);
  const now = new Date().toISOString();
  const ledgerId = createId();
  const paymentId = createId();

  const ledgerEntry: PartyLedgerEntry = {
    id: ledgerId,
    companyId: company.id,
    partyId: payload.partyId,
    entryDate: payload.paymentDate,
    receiptNumber,
    transactionType: 'payment_received',
    referenceId: paymentId,
    description: `Payment received via ${payload.paymentMethod.replace('_', ' ')} (${account.name})${
      payload.transactionReference ? ` Ref: ${payload.transactionReference}` : ''
    }`,
    debit: 0,
    credit: amt,
    createdBy: actor.username,
    createdAt: now,
  };

  const payment: PaymentReceipt = {
    id: paymentId,
    companyId: company.id,
    receiptNumber,
    partyId: payload.partyId,
    paymentDate: payload.paymentDate,
    amount: amt,
    paymentMethod: payload.paymentMethod,
    accountId: account.id,
    transactionReference: payload.transactionReference.trim(),
    remarks: payload.remarks.trim(),
    ledgerEntryId: ledgerId,
    status: 'approved',
    createdBy: actor.username,
    createdAt: now,
  };

  // Update cash/bank balance; DO NOT duplicate income (already recorded when service charges were billed)
  let next: WMSDatabase = {
    ...db,
    paymentReceipts: [payment, ...db.paymentReceipts],
    partyLedgerEntries: [...db.partyLedgerEntries, ledgerEntry],
    cashBankAccounts: db.cashBankAccounts.map((a) =>
      a.id === account.id ? { ...a, currentBalance: Math.round((a.currentBalance + amt) * 100) / 100 } : a
    ),
  };

  next = appendActivity(
    next,
    actor,
    'Payments',
    'PAYMENT_RECEIVED',
    `Recorded payment ${receiptNumber} of ${company.currency} ${amt} into ${account.name}`
  );
  saveDatabase(next);
  return { db: next, payment };
}

export function createStorageBill(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    partyId: string;
    stockLotId?: string;
    method: StorageChargeMethod;
    periodStart: string;
    periodEnd: string;
    billedQuantity: number;
    rate: number;
  }
): { db: WMSDatabase; bill: StorageBillingRecord } {
  const days = payload.method === 'fixed_monthly' ? 30 : daysBetweenInclusive(payload.periodStart, payload.periodEnd);
  if (days <= 0) throw new Error('Period end date must be on or after start date.');

  // Prevent duplicate billing for overlapping periods on the same party + lot
  const overlap = db.storageBillingRecords.some(
    (b) =>
      b.companyId === company.id &&
      b.status !== 'cancelled' &&
      b.partyId === payload.partyId &&
      (b.stockLotId ?? '') === (payload.stockLotId ?? '') &&
      !(payload.periodEnd < b.periodStart || payload.periodStart > b.periodEnd)
  );
  if (overlap) {
    throw new Error('Storage charges already billed for an overlapping period on this party/lot.');
  }

  const qty = Number(payload.billedQuantity);
  const rate = Number(payload.rate);
  if (qty <= 0 || rate <= 0) throw new Error('Quantity and rate must be greater than zero.');

  const totalAmount =
    payload.method === 'fixed_monthly'
      ? Math.round(rate * 100) / 100
      : Math.round(qty * days * rate * 100) / 100;

  const lot = payload.stockLotId ? db.stockLots.find((l) => l.id === payload.stockLotId) : undefined;
  const existingBills = db.storageBillingRecords
    .filter((b) => b.companyId === company.id)
    .map((b) => b.billNumber);
  const billNumber = nextSequentialCode(company.receiptPrefixes.storage || 'STG', existingBills);
  const now = new Date().toISOString();
  const ledgerEntryId = createId();

  const bill: StorageBillingRecord = {
    id: createId(),
    companyId: company.id,
    billNumber,
    partyId: payload.partyId,
    stockLotId: lot?.id,
    containerNumber: lot?.containerNumber,
    itemName: lot?.itemName,
    method: payload.method,
    periodStart: payload.periodStart,
    periodEnd: payload.periodEnd,
    billedQuantity: qty,
    daysCount: days,
    rate,
    totalAmount,
    status: 'approved',
    ledgerEntryId,
    createdBy: actor.username,
    createdAt: now,
  };

  const ledgerEntry: PartyLedgerEntry = {
    id: ledgerEntryId,
    companyId: company.id,
    partyId: payload.partyId,
    entryDate: payload.periodEnd,
    receiptNumber: billNumber,
    transactionType: 'storage_charges',
    referenceId: bill.id,
    description: `Storage charges (${payload.periodStart} to ${payload.periodEnd})${
      lot ? ` — ${lot.itemName} (${lot.containerNumber})` : ''
    }`,
    debit: totalAmount,
    credit: 0,
    createdBy: actor.username,
    createdAt: now,
  };

  const incomeEntry: IncomeExpenseEntry = {
    id: createId(),
    companyId: company.id,
    entryDate: payload.periodEnd,
    entryType: 'income',
    category: 'Storage Charges',
    amount: totalAmount,
    description: `Storage billing ${billNumber} (${payload.periodStart} - ${payload.periodEnd})`,
    referenceNumber: billNumber,
    isAutoBilledService: true,
    createdBy: actor.username,
    createdAt: now,
  };

  let next: WMSDatabase = {
    ...db,
    storageBillingRecords: [bill, ...db.storageBillingRecords],
    partyLedgerEntries: [...db.partyLedgerEntries, ledgerEntry],
    incomeExpenseEntries: [...db.incomeExpenseEntries, incomeEntry],
  };
  next = appendActivity(
    next,
    actor,
    'Storage Charges',
    'CREATE_STORAGE_BILL',
    `Posted storage bill ${billNumber} (${company.currency} ${totalAmount})`
  );
  saveDatabase(next);
  return { db: next, bill };
}

export function createManualIncomeExpense(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    entryDate: string;
    entryType: 'income' | 'expense';
    category: string;
    amount: number;
    accountId: string;
    description: string;
    referenceNumber: string;
  }
): WMSDatabase {
  const amt = Number(payload.amount);
  if (amt <= 0) throw new Error('Amount must be greater than zero.');
  const account = db.cashBankAccounts.find((a) => a.id === payload.accountId && a.companyId === company.id);
  if (!account) throw new Error('Select a valid cash/bank account.');

  const entry: IncomeExpenseEntry = {
    id: createId(),
    companyId: company.id,
    entryDate: payload.entryDate,
    entryType: payload.entryType,
    category: payload.category,
    amount: amt,
    accountId: account.id,
    description: payload.description.trim(),
    referenceNumber: payload.referenceNumber.trim(),
    isAutoBilledService: false,
    createdBy: actor.username,
    createdAt: new Date().toISOString(),
  };

  const delta = payload.entryType === 'income' ? amt : -amt;
  let next: WMSDatabase = {
    ...db,
    incomeExpenseEntries: [entry, ...db.incomeExpenseEntries],
    cashBankAccounts: db.cashBankAccounts.map((a) =>
      a.id === account.id ? { ...a, currentBalance: Math.round((a.currentBalance + delta) * 100) / 100 } : a
    ),
  };
  next = appendActivity(
    next,
    actor,
    'Finance',
    payload.entryType === 'income' ? 'RECORD_INCOME' : 'RECORD_EXPENSE',
    `${payload.category}: ${company.currency} ${amt} (${payload.description})`
  );
  saveDatabase(next);
  return next;
}

// ============================================================================
// PAGE SECURITY (SHA-256 SALTED LOCKS)
// ============================================================================

export async function setPageSecurityPassword(
  db: WMSDatabase,
  actor: SaaSUser,
  companyId: string,
  moduleKey: ModuleKey,
  plainPassword: string
): Promise<WMSDatabase> {
  if (plainPassword.length < 4) throw new Error('Page password must be at least 4 characters.');
  const { hash, salt } = await hashPassword(plainPassword);
  const existing = db.pageSecurityRules.find((r) => r.companyId === companyId && r.moduleKey === moduleKey);
  const now = new Date().toISOString();

  const updatedRules = existing
    ? db.pageSecurityRules.map((r) =>
        r.id === existing.id
          ? { ...r, isLocked: true, passwordHash: hash, salt, updatedBy: actor.username, updatedAt: now }
          : r
      )
    : [
        ...db.pageSecurityRules,
        {
          id: createId(),
          companyId,
          moduleKey,
          isLocked: true,
          passwordHash: hash,
          salt,
          updatedBy: actor.username,
          updatedAt: now,
        } satisfies PageSecurityRule,
      ];

  let next: WMSDatabase = { ...db, pageSecurityRules: updatedRules };
  next = appendActivity(next, actor, 'Security', 'LOCK_PAGE', `Enabled password protection on module "${moduleKey}"`);
  saveDatabase(next);
  return next;
}

export function removePageSecurityPassword(
  db: WMSDatabase,
  actor: SaaSUser,
  companyId: string,
  moduleKey: ModuleKey
): WMSDatabase {
  const updatedRules = db.pageSecurityRules.filter(
    (r) => !(r.companyId === companyId && r.moduleKey === moduleKey)
  );
  let next: WMSDatabase = { ...db, pageSecurityRules: updatedRules };
  next = appendActivity(next, actor, 'Security', 'UNLOCK_PAGE_RULE', `Removed password protection from module "${moduleKey}"`);
  saveDatabase(next);
  return next;
}

export async function verifyPageSecurityPassword(
  db: WMSDatabase,
  companyId: string,
  moduleKey: ModuleKey,
  plainPassword: string
): Promise<boolean> {
  const rule = db.pageSecurityRules.find((r) => r.companyId === companyId && r.moduleKey === moduleKey && r.isLocked);
  if (!rule) return true;
  return verifyPassword(plainPassword, rule.passwordHash, rule.salt);
}

// ============================================================================
// TENANT-ISOLATED BACKUP & RESTORE
// ============================================================================

export async function exportCompanyBackup(
  db: WMSDatabase,
  actor: SaaSUser,
  companyId: string
): Promise<{ payload: CompanyBackupPayload; db: WMSDatabase }> {
  const company = db.companies.find((c) => c.id === companyId);
  if (!company) throw new Error('Company not found.');

  const data: CompanyBackupPayload['data'] = {
    company,
    users: db.users.filter((u) => u.companyId === companyId),
    warehouses: db.warehouses.filter((x) => x.companyId === companyId),
    warehouseLocations: db.warehouseLocations.filter((x) => x.companyId === companyId),
    parties: db.parties.filter((x) => x.companyId === companyId),
    suppliers: db.suppliers.filter((x) => x.companyId === companyId),
    itemsMaster: db.itemsMaster.filter((x) => x.companyId === companyId),
    cashBankAccounts: db.cashBankAccounts.filter((x) => x.companyId === companyId),
    storageRateRules: db.storageRateRules.filter((x) => x.companyId === companyId),
    inwardReceipts: db.inwardReceipts.filter((x) => x.companyId === companyId),
    inwardItems: db.inwardItems.filter((x) => x.companyId === companyId),
    inwardExpenses: db.inwardExpenses.filter((x) => x.companyId === companyId),
    stockLots: db.stockLots.filter((x) => x.companyId === companyId),
    dispatchReceipts: db.dispatchReceipts.filter((x) => x.companyId === companyId),
    dispatchItems: db.dispatchItems.filter((x) => x.companyId === companyId),
    dispatchExpenses: db.dispatchExpenses.filter((x) => x.companyId === companyId),
    stockTransfers: db.stockTransfers.filter((x) => x.companyId === companyId),
    stockAdjustments: db.stockAdjustments.filter((x) => x.companyId === companyId),
    partyLedgerEntries: db.partyLedgerEntries.filter((x) => x.companyId === companyId),
    paymentReceipts: db.paymentReceipts.filter((x) => x.companyId === companyId),
    storageBillingRecords: db.storageBillingRecords.filter((x) => x.companyId === companyId),
    incomeExpenseEntries: db.incomeExpenseEntries.filter((x) => x.companyId === companyId),
    pageSecurityRules: db.pageSecurityRules.filter((x) => x.companyId === companyId),
  };

  const checksum = await computePayloadChecksum(data);
  const payload: CompanyBackupPayload = {
    format: 'VaultWMS-Company-Backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    exportedBy: actor.username,
    companyId: company.id,
    companyCode: company.companyCode,
    companyName: company.name,
    checksum,
    data,
  };

  const next = appendActivity(db, actor, 'Backup & Restore', 'EXPORT_BACKUP', `Exported full backup for ${company.name}`);
  saveDatabase(next);
  return { payload, db: next };
}

export async function validateAndRestoreCompanyBackup(
  db: WMSDatabase,
  actor: SaaSUser,
  targetCompanyId: string,
  rawJson: string
): Promise<WMSDatabase> {
  let parsed: CompanyBackupPayload;
  try {
    parsed = JSON.parse(rawJson) as CompanyBackupPayload;
  } catch {
    throw new Error('Invalid JSON file. Backup cannot be parsed.');
  }

  if (parsed.format !== 'VaultWMS-Company-Backup' || !parsed.version || !parsed.data || !parsed.checksum) {
    throw new Error('Unsupported or incomplete VaultWMS backup file.');
  }

  if (parsed.companyId !== targetCompanyId && actor.role !== 'super_admin') {
    throw new Error('Tenant isolation error: Backup belongs to a different company.');
  }

  const computedChecksum = await computePayloadChecksum(parsed.data);
  if (computedChecksum !== parsed.checksum) {
    throw new Error('Backup integrity check failed (checksum mismatch). File may be corrupted or tampered.');
  }

  const cid = targetCompanyId;
  const d = parsed.data;

  let next: WMSDatabase = {
    ...db,
    companies: db.companies.map((c) => (c.id === cid ? { ...d.company, id: cid } : c)),
    users: [...db.users.filter((u) => u.companyId !== cid), ...d.users.map((u) => ({ ...u, companyId: cid }))],
    warehouses: [...db.warehouses.filter((x) => x.companyId !== cid), ...d.warehouses.map((x) => ({ ...x, companyId: cid }))],
    warehouseLocations: [...db.warehouseLocations.filter((x) => x.companyId !== cid), ...d.warehouseLocations.map((x) => ({ ...x, companyId: cid }))],
    parties: [...db.parties.filter((x) => x.companyId !== cid), ...d.parties.map((x) => ({ ...x, companyId: cid }))],
    suppliers: [...db.suppliers.filter((x) => x.companyId !== cid), ...d.suppliers.map((x) => ({ ...x, companyId: cid }))],
    itemsMaster: [...db.itemsMaster.filter((x) => x.companyId !== cid), ...d.itemsMaster.map((x) => ({ ...x, companyId: cid }))],
    cashBankAccounts: [...db.cashBankAccounts.filter((x) => x.companyId !== cid), ...d.cashBankAccounts.map((x) => ({ ...x, companyId: cid }))],
    storageRateRules: [...db.storageRateRules.filter((x) => x.companyId !== cid), ...d.storageRateRules.map((x) => ({ ...x, companyId: cid }))],
    inwardReceipts: [...db.inwardReceipts.filter((x) => x.companyId !== cid), ...d.inwardReceipts.map((x) => ({ ...x, companyId: cid }))],
    inwardItems: [...db.inwardItems.filter((x) => x.companyId !== cid), ...d.inwardItems.map((x) => ({ ...x, companyId: cid }))],
    inwardExpenses: [...db.inwardExpenses.filter((x) => x.companyId !== cid), ...d.inwardExpenses.map((x) => ({ ...x, companyId: cid }))],
    stockLots: [...db.stockLots.filter((x) => x.companyId !== cid), ...d.stockLots.map((x) => ({ ...x, companyId: cid }))],
    dispatchReceipts: [...db.dispatchReceipts.filter((x) => x.companyId !== cid), ...d.dispatchReceipts.map((x) => ({ ...x, companyId: cid }))],
    dispatchItems: [...db.dispatchItems.filter((x) => x.companyId !== cid), ...d.dispatchItems.map((x) => ({ ...x, companyId: cid }))],
    dispatchExpenses: [...db.dispatchExpenses.filter((x) => x.companyId !== cid), ...d.dispatchExpenses.map((x) => ({ ...x, companyId: cid }))],
    stockTransfers: [...db.stockTransfers.filter((x) => x.companyId !== cid), ...d.stockTransfers.map((x) => ({ ...x, companyId: cid }))],
    stockAdjustments: [...db.stockAdjustments.filter((x) => x.companyId !== cid), ...d.stockAdjustments.map((x) => ({ ...x, companyId: cid }))],
    partyLedgerEntries: [...db.partyLedgerEntries.filter((x) => x.companyId !== cid), ...d.partyLedgerEntries.map((x) => ({ ...x, companyId: cid }))],
    paymentReceipts: [...db.paymentReceipts.filter((x) => x.companyId !== cid), ...d.paymentReceipts.map((x) => ({ ...x, companyId: cid }))],
    storageBillingRecords: [...db.storageBillingRecords.filter((x) => x.companyId !== cid), ...d.storageBillingRecords.map((x) => ({ ...x, companyId: cid }))],
    incomeExpenseEntries: [...db.incomeExpenseEntries.filter((x) => x.companyId !== cid), ...d.incomeExpenseEntries.map((x) => ({ ...x, companyId: cid }))],
    pageSecurityRules: [...db.pageSecurityRules.filter((x) => x.companyId !== cid), ...d.pageSecurityRules.map((x) => ({ ...x, companyId: cid }))],
  };

  next = appendActivity(
    next,
    actor,
    'Backup & Restore',
    'RESTORE_BACKUP',
    `Restored company backup exported at ${parsed.exportedAt} (${d.parties.length} parties, ${d.inwardReceipts.length} inwards)`,
    cid
  );
  saveDatabase(next);
  return next;
}

// ============================================================================
// SAAS SUPER ADMIN: INVITATIONS, COMPANIES, SUBSCRIPTIONS, USER PROVISIONING
// ============================================================================

export function createInvitationLink(
  db: WMSDatabase,
  actor: SaaSUser,
  payload: {
    companyNameHint: string;
    customerEmail: string;
    customerPhone: string;
    planName: SubscriptionPlan;
    planDays: number;
    planAmount: number;
    allowAdditionalUsers: boolean;
    maxUsers: number;
    maxUses: number;
    expiresInDays: number;
  }
): { db: WMSDatabase; invitation: InvitationLink } {
  const exp = new Date();
  exp.setDate(exp.getDate() + Math.max(1, payload.expiresInDays));
  const invitation: InvitationLink = {
    id: createId(),
    token: generateSecureToken(16),
    companyNameHint: payload.companyNameHint.trim(),
    customerEmail: payload.customerEmail.trim(),
    customerPhone: payload.customerPhone.trim(),
    planName: payload.planName,
    planDays: payload.planDays,
    planAmount: payload.planAmount,
    allowAdditionalUsers: payload.allowAdditionalUsers,
    maxUsers: payload.allowAdditionalUsers ? Math.max(2, payload.maxUsers) : 1,
    maxUses: Math.max(1, payload.maxUses),
    usedCount: 0,
    isActive: true,
    expiresAt: exp.toISOString(),
    createdAt: new Date().toISOString(),
    createdBy: actor.username,
  };

  let next = { ...db, invitationLinks: [invitation, ...db.invitationLinks] };
  next = appendActivity(
    next,
    actor,
    'Super Admin',
    'CREATE_INVITATION',
    `Generated invitation link for ${invitation.companyNameHint || invitation.customerEmail || 'New Customer'} (${invitation.planName})`,
    null
  );
  saveDatabase(next);
  return { db: next, invitation };
}

export async function registerCompanyViaInvitation(
  db: WMSDatabase,
  token: string,
  payload: {
    companyName: string;
    city: string;
    country: string;
    phone: string;
    email: string;
    adminFullName: string;
    adminUsername: string;
    adminPassword: string;
  }
): Promise<{ db: WMSDatabase; company: Company; user: SaaSUser }> {
  const invite = db.invitationLinks.find((i) => i.token === token.trim());
  if (!invite) throw new Error('Invalid invitation token.');
  if (!invite.isActive) throw new Error('This invitation link has been revoked.');
  if (invite.usedCount >= invite.maxUses) throw new Error('This invitation link has reached its maximum uses.');
  if (new Date(invite.expiresAt).getTime() < Date.now()) throw new Error('This invitation link has expired.');

  const usernameTaken = db.users.some((u) => u.username.toLowerCase() === payload.adminUsername.trim().toLowerCase());
  if (usernameTaken) throw new Error('Username is already taken.');
  if (payload.adminPassword.length < 6) throw new Error('Password must be at least 6 characters.');

  const existingCodes = db.companies.map((c) => c.companyCode);
  const companyCode = nextSequentialCode('COMP', existingCodes, false);
  const companyId = createId();
  const now = new Date().toISOString();

  const company: Company = {
    id: companyId,
    companyCode,
    name: payload.companyName.trim(),
    address: '',
    city: payload.city.trim(),
    country: payload.country.trim(),
    phone: payload.phone.trim(),
    email: payload.email.trim(),
    currency: 'PKR',
    dateFormat: 'YYYY-MM-DD',
    defaultLanguage: 'en',
    status: 'active',
    allowAdditionalUsers: invite.allowAdditionalUsers,
    maxUsers: invite.maxUsers,
    receiptPrefixes: { ...DEFAULT_PREFIXES },
    categories: {
      itemCategories: [...DEFAULT_CATEGORIES.itemCategories],
      units: [...DEFAULT_CATEGORIES.units],
      inwardExpenseCategories: [...DEFAULT_CATEGORIES.inwardExpenseCategories],
      outwardExpenseCategories: [...DEFAULT_CATEGORIES.outwardExpenseCategories],
      incomeCategories: [...DEFAULT_CATEGORIES.incomeCategories],
      businessExpenseCategories: [...DEFAULT_CATEGORIES.businessExpenseCategories],
      paymentMethods: [...DEFAULT_CATEGORIES.paymentMethods],
    },
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
    createdAt: now,
    updatedAt: now,
  };

  const end = new Date();
  end.setDate(end.getDate() + invite.planDays);
  const subscription: Subscription = {
    id: createId(),
    companyId,
    planName: invite.planName,
    amount: invite.planAmount,
    currency: 'USD',
    status: 'active',
    isEnabled: true,
    startDate: todayIsoDate(),
    expiryDate: end.toISOString().slice(0, 10),
    notes: `Registered via invitation token ${invite.token.slice(0, 8)}...`,
    createdAt: now,
  };

  const { hash, salt } = await hashPassword(payload.adminPassword);
  const user: SaaSUser = {
    id: createId(),
    companyId,
    username: payload.adminUsername.trim(),
    fullName: payload.adminFullName.trim(),
    email: payload.email.trim(),
    phone: payload.phone.trim(),
    passwordHash: hash,
    passwordSalt: salt,
    role: 'company_admin',
    permissions: DEFAULT_ADMIN_PERMISSIONS,
    isActive: true,
    createdAt: now,
  };

  const defaultCash: CashBankAccount = {
    id: createId(),
    companyId,
    name: 'Cash in Hand',
    accountType: 'cash',
    accountNumber: 'CASH-001',
    openingBalance: 0,
    currentBalance: 0,
    isActive: true,
  };

  let next: WMSDatabase = {
    ...db,
    companies: [...db.companies, company],
    subscriptions: [...db.subscriptions, subscription],
    users: [...db.users, user],
    cashBankAccounts: [...db.cashBankAccounts, defaultCash],
    invitationLinks: db.invitationLinks.map((i) =>
      i.id === invite.id ? { ...i, usedCount: i.usedCount + 1 } : i
    ),
  };

  next = appendActivity(
    next,
    user,
    'SaaS Onboarding',
    'REGISTER_COMPANY',
    `New company ${company.name} (${company.companyCode}) onboarded via invitation`
  );
  saveDatabase(next);
  return { db: next, company, user };
}

export async function createTenantUser(
  db: WMSDatabase,
  actor: SaaSUser,
  company: Company,
  payload: {
    username: string;
    fullName: string;
    email: string;
    phone: string;
    password: string;
    role: Exclude<UserRole, 'super_admin'>;
    permissions?: UserPermissions;
  }
): Promise<WMSDatabase> {
  if (!company.allowAdditionalUsers && actor.role !== 'super_admin') {
    throw new Error('Additional user creation is disabled for this company by the Super Admin.');
  }
  const currentCount = db.users.filter((u) => u.companyId === company.id).length;
  if (currentCount >= company.maxUsers && actor.role !== 'super_admin') {
    throw new Error(`Maximum user limit (${company.maxUsers}) reached for this subscription.`);
  }
  if (db.users.some((u) => u.username.toLowerCase() === payload.username.trim().toLowerCase())) {
    throw new Error('Username already exists.');
  }

  const { hash, salt } = await hashPassword(payload.password);
  const newUser: SaaSUser = {
    id: createId(),
    companyId: company.id,
    username: payload.username.trim(),
    fullName: payload.fullName.trim(),
    email: payload.email.trim(),
    phone: payload.phone.trim(),
    passwordHash: hash,
    passwordSalt: salt,
    role: payload.role,
    permissions: payload.permissions ?? ROLE_DEFAULT_PERMISSIONS[payload.role],
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  let next = { ...db, users: [...db.users, newUser] };
  next = appendActivity(
    next,
    actor,
    'User Management',
    'CREATE_USER',
    `Created user ${newUser.username} with role ${newUser.role}`,
    company.id
  );
  saveDatabase(next);
  return next;
}

export function computePartyBalance(db: WMSDatabase, companyId: string, partyId: string): {
  opening: number;
  inwardCharges: number;
  outwardCharges: number;
  storageCharges: number;
  otherCharges: number;
  totalCharges: number;
  paymentsReceived: number;
  remainingBalance: number;
} {
  const entries = db.partyLedgerEntries.filter((e) => e.companyId === companyId && e.partyId === partyId);
  let opening = 0;
  let inwardCharges = 0;
  let outwardCharges = 0;
  let storageCharges = 0;
  let otherCharges = 0;
  let paymentsReceived = 0;

  for (const e of entries) {
    if (e.transactionType === 'opening_balance') opening += e.debit - e.credit;
    else if (e.transactionType === 'inward_charges') inwardCharges += e.debit - e.credit;
    else if (e.transactionType === 'outward_charges') outwardCharges += e.debit - e.credit;
    else if (e.transactionType === 'storage_charges') storageCharges += e.debit - e.credit;
    else if (e.transactionType === 'payment_received') paymentsReceived += e.credit - e.debit;
    else otherCharges += e.debit - e.credit;
  }

  const totalCharges = opening + inwardCharges + outwardCharges + storageCharges + otherCharges;
  const remainingBalance = Math.round((totalCharges - paymentsReceived) * 100) / 100;
  return {
    opening,
    inwardCharges,
    outwardCharges,
    storageCharges,
    otherCharges,
    totalCharges,
    paymentsReceived,
    remainingBalance,
  };
}
