export type Language = 'en' | 'ur';

export type UserRole =
  | 'super_admin'
  | 'company_admin'
  | 'warehouse_manager'
  | 'accountant'
  | 'inward_operator'
  | 'dispatch_operator'
  | 'viewer';

export type ModuleKey =
  | 'dashboard'
  | 'parties'
  | 'suppliers'
  | 'warehouses'
  | 'inward'
  | 'stock'
  | 'dispatch'
  | 'transfers'
  | 'adjustments'
  | 'ledger'
  | 'payments'
  | 'storage_charges'
  | 'income_expenses'
  | 'party_ranking'
  | 'reports'
  | 'barcodes'
  | 'activity_log'
  | 'settings'
  | 'user_management'
  | 'backup_restore'
  | 'super_admin';

export interface UserPermissions {
  createReceipts: boolean;
  editReceipts: boolean;
  cancelRecords: boolean;
  stockAdjustments: boolean;
  paymentCollection: boolean;
  viewFinancials: boolean;
  exportReports: boolean;
  manageSettings: boolean;
  manageSecurity: boolean;
  manageBackup: boolean;
}

export interface ReceiptPrefixes {
  inward: string;
  dispatch: string;
  payment: string;
  transfer: string;
  storage: string;
  adjustment: string;
  party: string;
  supplier: string;
}

export interface DynamicCategories {
  itemCategories: string[];
  units: string[];
  inwardExpenseCategories: string[];
  outwardExpenseCategories: string[];
  incomeCategories: string[];
  businessExpenseCategories: string[];
  paymentMethods: ('cash' | 'bank_transfer' | 'cheque' | 'other')[];
}

export interface NotificationPreferences {
  expiryAlerts: boolean;
  lowActivityAlerts: boolean;
  paymentAlerts: boolean;
  securityAlerts: boolean;
}

export interface Company {
  id: string;
  companyCode: string;
  name: string;
  logoDataUrl?: string;
  address: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  currency: string;
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY';
  defaultLanguage: Language;
  status: 'active' | 'inactive' | 'suspended';
  allowAdditionalUsers: boolean;
  maxUsers: number;
  receiptPrefixes: ReceiptPrefixes;
  categories: DynamicCategories;
  notificationPrefs: NotificationPreferences;
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionPlan = 'monthly' | 'yearly' | 'custom';
export type SubscriptionStatus = 'active' | 'inactive' | 'expired' | 'suspended';

export interface Subscription {
  id: string;
  companyId: string;
  planName: SubscriptionPlan;
  amount: number;
  currency: string;
  status: SubscriptionStatus;
  isEnabled: boolean;
  startDate: string;
  expiryDate: string;
  notes: string;
  createdAt: string;
}

export interface InvitationLink {
  id: string;
  token: string;
  companyNameHint: string;
  customerEmail: string;
  customerPhone: string;
  planName: SubscriptionPlan;
  planDays: number;
  planAmount: number;
  allowAdditionalUsers: boolean;
  maxUsers: number;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: string;
  createdAt: string;
  createdBy: string;
}

export interface SaaSUser {
  id: string;
  companyId: string | null; // null for Super Admin
  username: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  permissions: UserPermissions;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface Warehouse {
  id: string;
  companyId: string;
  code: string;
  name: string;
  location: string;
  address: string;
  managerName: string;
  contactNumber: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface WarehouseLocation {
  id: string;
  companyId: string;
  warehouseId: string;
  locationType: 'section' | 'rack' | 'shelf' | 'bin';
  code: string;
  name: string;
  status: 'active' | 'inactive';
}

export interface Party {
  id: string;
  companyId: string;
  partyCode: string;
  name: string;
  contactPerson: string;
  mobile: string;
  whatsapp: string;
  address: string;
  city: string;
  email: string;
  openingBalance: number;
  status: 'active' | 'inactive';
  remarks: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  companyId: string;
  supplierCode: string;
  name: string;
  contactNumber: string;
  address: string;
  openingBalance: number;
  status: 'active' | 'inactive';
  remarks: string;
  createdAt: string;
}

export interface ItemMaster {
  id: string;
  companyId: string;
  itemCode: string;
  name: string;
  category: string;
  defaultUnit: string;
  barcode: string;
  description: string;
  isActive: boolean;
}

export interface CashBankAccount {
  id: string;
  companyId: string;
  name: string;
  accountType: 'cash' | 'bank';
  accountNumber: string;
  openingBalance: number;
  currentBalance: number;
  isActive: boolean;
}

export type StorageChargeMethod =
  | 'per_carton_per_day'
  | 'per_pallet_per_day'
  | 'per_container_per_day'
  | 'per_sqft_per_day'
  | 'fixed_monthly';

export interface StorageRateRule {
  id: string;
  companyId: string;
  partyId: string | null; // null means company default
  method: StorageChargeMethod;
  rate: number;
  unitLabel: string;
  isActive: boolean;
}

export interface InwardItem {
  id: string;
  companyId: string;
  inwardReceiptId: string;
  itemMasterId?: string;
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
  serviceCharge?: number;
  allocatedExpense: number;
  perUnitExpense: number;
}

export type ExpenseAllocationMethod = 'overall' | 'specific_item' | 'distributed';

export interface InwardExpense {
  id: string;
  companyId: string;
  inwardReceiptId: string;
  expenseName: string;
  category: string;
  amount: number;
  description: string;
  allocationMethod: ExpenseAllocationMethod;
  relatedInwardItemId?: string;
  billableToParty: boolean;
}

export interface InwardReceipt {
  id: string;
  companyId: string;
  receiptNumber: string;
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
  totalQuantity: number;
  overallContainerCharge?: number;
  totalServiceCharges?: number;
  totalExpenses: number;
  totalPartyBill?: number;
  status: 'approved' | 'cancelled';
  createdBy: string;
  createdAt: string;
}

export interface StockLot {
  id: string;
  companyId: string;
  inwardReceiptId: string;
  inwardReceiptNumber: string;
  inwardItemId: string;
  partyId: string;
  supplierId?: string;
  containerNumber: string;
  itemCode: string;
  itemName: string;
  unit: string;
  warehouseId: string;
  locationId?: string;
  receivedQty: number;
  dispatchedQty: number;
  returnedQty: number;
  damagedQty: number;
  missingQty: number;
  availableQty: number;
  receivedAt: string;
  barcode: string;
}

export interface DispatchItem {
  id: string;
  companyId: string;
  dispatchReceiptId: string;
  stockLotId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  dispatchQty: number;
  remainingAfterDispatch: number;
}

export interface DispatchExpense {
  id: string;
  companyId: string;
  dispatchReceiptId: string;
  expenseName: string;
  category: string;
  amount: number;
  description: string;
  relatedItemName?: string;
  billableToParty: boolean;
}

export interface DispatchReceipt {
  id: string;
  companyId: string;
  receiptNumber: string;
  dispatchedAt: string;
  partyId: string;
  inwardReceiptId: string;
  inwardReceiptNumber: string;
  containerNumber: string;
  warehouseId: string;
  vehicleNumber: string;
  driverName: string;
  driverMobile: string;
  destinationCompany?: string;
  remarks: string;
  totalDispatchedQty: number;
  totalExpenses: number;
  status: 'approved' | 'cancelled';
  createdBy: string;
  createdAt: string;
}

export interface StockTransfer {
  id: string;
  companyId: string;
  transferNumber: string;
  transferredAt: string;
  sourceLotId: string;
  targetLotId: string;
  partyId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  fromWarehouseId: string;
  fromLocationId?: string;
  toWarehouseId: string;
  toLocationId?: string;
  quantity: number;
  remarks: string;
  createdBy: string;
}

export interface StockAdjustment {
  id: string;
  companyId: string;
  adjustmentNumber: string;
  adjustedAt: string;
  stockLotId: string;
  partyId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  adjustmentType: 'return' | 'damaged' | 'missing' | 'adjustment';
  quantity: number;
  reason: string;
  attachmentNote: string;
  authorizedBy: string;
  createdAt: string;
}

export type LedgerTransactionType =
  | 'opening_balance'
  | 'inward_charges'
  | 'outward_charges'
  | 'storage_charges'
  | 'other_service_charges'
  | 'payment_received'
  | 'adjustment'
  | 'reversal';

export interface PartyLedgerEntry {
  id: string;
  companyId: string;
  partyId: string;
  entryDate: string;
  receiptNumber: string;
  transactionType: LedgerTransactionType;
  referenceId?: string;
  description: string;
  debit: number;
  credit: number;
  createdBy: string;
  createdAt: string;
}

export interface PaymentReceipt {
  id: string;
  companyId: string;
  receiptNumber: string;
  partyId: string;
  paymentDate: string;
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'cheque' | 'other';
  accountId: string;
  transactionReference: string;
  remarks: string;
  ledgerEntryId: string;
  status: 'approved' | 'cancelled';
  createdBy: string;
  createdAt: string;
}

export interface StorageBillingRecord {
  id: string;
  companyId: string;
  billNumber: string;
  partyId: string;
  stockLotId?: string;
  containerNumber?: string;
  itemName?: string;
  method: StorageChargeMethod;
  periodStart: string;
  periodEnd: string;
  billedQuantity: number;
  daysCount: number;
  rate: number;
  totalAmount: number;
  status: 'pending' | 'approved' | 'cancelled';
  ledgerEntryId?: string;
  createdBy: string;
  createdAt: string;
}

export interface IncomeExpenseEntry {
  id: string;
  companyId: string;
  entryDate: string;
  entryType: 'income' | 'expense';
  category: string;
  amount: number;
  accountId?: string;
  description: string;
  referenceNumber: string;
  isAutoBilledService: boolean;
  createdBy: string;
  createdAt: string;
}

export interface PageSecurityRule {
  id: string;
  companyId: string;
  moduleKey: ModuleKey;
  isLocked: boolean;
  passwordHash: string;
  salt: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  companyId: string | null;
  userId: string;
  username: string;
  userRole: UserRole;
  module: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface WMSDatabase {
  schemaVersion: number;
  companies: Company[];
  subscriptions: Subscription[];
  invitationLinks: InvitationLink[];
  users: SaaSUser[];
  warehouses: Warehouse[];
  warehouseLocations: WarehouseLocation[];
  parties: Party[];
  suppliers: Supplier[];
  itemsMaster: ItemMaster[];
  cashBankAccounts: CashBankAccount[];
  storageRateRules: StorageRateRule[];
  inwardReceipts: InwardReceipt[];
  inwardItems: InwardItem[];
  inwardExpenses: InwardExpense[];
  stockLots: StockLot[];
  dispatchReceipts: DispatchReceipt[];
  dispatchItems: DispatchItem[];
  dispatchExpenses: DispatchExpense[];
  stockTransfers: StockTransfer[];
  stockAdjustments: StockAdjustment[];
  partyLedgerEntries: PartyLedgerEntry[];
  paymentReceipts: PaymentReceipt[];
  storageBillingRecords: StorageBillingRecord[];
  incomeExpenseEntries: IncomeExpenseEntry[];
  pageSecurityRules: PageSecurityRule[];
  activityLogs: ActivityLogEntry[];
}

export interface CompanyBackupPayload {
  format: 'VaultWMS-Company-Backup';
  version: number;
  exportedAt: string;
  exportedBy: string;
  companyId: string;
  companyCode: string;
  companyName: string;
  checksum: string;
  data: {
    company: Company;
    users: SaaSUser[];
    warehouses: Warehouse[];
    warehouseLocations: WarehouseLocation[];
    parties: Party[];
    suppliers: Supplier[];
    itemsMaster: ItemMaster[];
    cashBankAccounts: CashBankAccount[];
    storageRateRules: StorageRateRule[];
    inwardReceipts: InwardReceipt[];
    inwardItems: InwardItem[];
    inwardExpenses: InwardExpense[];
    stockLots: StockLot[];
    dispatchReceipts: DispatchReceipt[];
    dispatchItems: DispatchItem[];
    dispatchExpenses: DispatchExpense[];
    stockTransfers: StockTransfer[];
    stockAdjustments: StockAdjustment[];
    partyLedgerEntries: PartyLedgerEntry[];
    paymentReceipts: PaymentReceipt[];
    storageBillingRecords: StorageBillingRecord[];
    incomeExpenseEntries: IncomeExpenseEntry[];
    pageSecurityRules: PageSecurityRule[];
  };
}
