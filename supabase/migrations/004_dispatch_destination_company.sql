-- Add destination company (Dispatched To) column to dispatch_receipts
ALTER TABLE dispatch_receipts
ADD COLUMN IF NOT EXISTS destination_company TEXT DEFAULT '';
