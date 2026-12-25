# VaultWMS — Enterprise 3PL Warehouse Management & Multi-Tenant SaaS Platform

VaultWMS is a third-party logistics (3PL) warehouse custody, operations, and financial management platform built with **React 19, TypeScript, Vite, Tailwind CSS**, and prepared for **Supabase** (PostgreSQL + RLS + Auth) and **Vercel** deployment.

> **Core 3PL Accounting & Custody Principle:** Stored goods belong strictly to their respective **Parties** (customers), never to warehouse-owned inventory. Billed inward unloading, outward loading, and storage charges post as Party Receivables + Warehouse Service Income; collecting payments increases Cash/Bank and reduces Party Receivables without double-counting income.

## Key Modules Implemented
- **Main Dashboard**: Live KPIs calculated from actual records, warehouse stock breakdown, 6 interactive Recharts analytics charts, and recent activity feed.
- **Party & Supplier Management**: Auto-coded parties (`PTY-0001`) and suppliers (`SUP-0001`), individual accounts, opening balances, and direct ledger links.
- **Multiple Warehouses & Internal Locations**: Unlimited warehouses (`WH-01`, etc.) with Sections, Racks, Shelves, and Bins.
- **Container Inward & Unloading Expenses**: Multi-item receipts with per-item warehouse/location allocation, `+` expense rows, and 3 allocation methods (`overall`, `specific_item`, `distributed`).
- **Item-wise Stock Management**: Live lot tracking linked to inward receipt, container, party, warehouse, and rack.
- **Goods Dispatch & Outward Expenses**: Partial dispatch support, negative-stock prevention, `+` loading expense rows, and printable/PDF receipts.
- **Stock Transfers & Returns/Damaged/Adjustments**: Warehouse-to-warehouse moves preserving party ownership, plus authorized adjustments.
- **Party Ledger, Payment Collection & Storage Billing**: Running balances, printable/PDF payment receipts, and duplicate-period protected storage billing (`per carton/day`, `per pallet/day`, `per container/day`, `per sq ft/day`, `fixed monthly`).
- **Income, Expenses & P&L**: Separate operating expenses, Cash/Bank account balances, and Profit & Loss reporting.
- **Party Performance Ranking & 23 Reports**: Monthly/yearly party ranking and 23 filterable reports with PDF, Excel (`.xlsx`), and Print exports.
- **Barcodes & QR Codes**: Code128 SVG barcodes, QR codes for containers/receipts/locations, and handheld-scanner-ready lookup.
- **Bilingual English (LTR) & Urdu (RTL)**: Instant language & layout direction switcher without affecting stored data.
- **Page Security & Access Control**: Lock/unlock individual modules using salted SHA-256 password hashing.
- **Data Backup & Restore**: Tenant-isolated `.json` backup export with SHA-256 integrity checksum and validated restore.
- **Super Admin SaaS Console**: Multi-company tenant management, invitation token onboarding links, subscription ON/OFF & expiry management, and per-company user creation control.

## Default Local Credentials
- **Company Admin**: `admin` / `Admin@1234`
- **Super Admin**: `superadmin` / `Admin@1234`

## Commands
```bash
npm install
npm run dev      # Start local dev server
npm run build    # Type-check & production Vite build
npm run lint     # Run oxlint
```

## Phase 2: Supabase Setup
1. Apply `supabase/migrations/001_initial_wms_schema.sql` to your Supabase PostgreSQL project.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Deploy cleanly to Vercel using the included `vercel.json` SPA rewrite configuration.
