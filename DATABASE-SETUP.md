# ARGUS main database on Supabase: setup in 5 minutes

ARGUS keeps working without a database (MQTT only). With the database connected:

- every purchase order, receipt, cancellation, stock edit, tray count, conveyor run and lot is saved
  within about 2 seconds of the change (and again every 10 s);
- a refreshed page, a new phone or laptop, or a restarted broker loads the latest saved data back;
- the full ledger is kept for ever (the screen shows the newest 300 events).

## 1. Create the Supabase project

1. Go to supabase.com → sign in (GitHub is fine) → **New project**.
2. Name `argus`, **set a database password and write it down**, region **South Asia (Mumbai)**
   or Southeast Asia (Singapore), Free plan → **Create new project**. Wait ~2 minutes.

## 2. Load the database file

1. Left menu → **SQL Editor** → **New query**.
2. Paste the whole of `db/schema.sql` (same as `argus_database_schema.sql`) → **Run**.
   You should see "Success. No rows returned".
3. Left menu → **Table Editor**: 5 tables `argus_state, argus_items, argus_orders, argus_events,
   argus_lots` (Row Level Security is ON for them, which is what we want).

## 3. Give Vercel the connection string

1. In Supabase press the green **Connect** button at the top.
2. Choose **Transaction pooler** (port **6543**). Do not use "Direct connection": it is IPv6 only
   and does not work from Vercel.
3. Copy the URI. It looks like
   `postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`
4. Replace `[YOUR-PASSWORD]` (brackets too) with your database password. If the password has
   `@ : / ? # %` in it, either reset it in Supabase (Settings → Database) to letters and digits only,
   or URL-encode those characters.
5. Vercel → your ARGUS project → **Settings → Environment Variables** → Key `DATABASE_URL`,
   Value = that URI, tick Production, Preview and Development → **Save**.

## 3b. Redeploy

Upload the new site zip to Vercel, or Deployments → latest → **⋯ → Redeploy**. Environment
variables only take effect after a redeploy.

## 4. Check it

1. Open `https://<your-site>.vercel.app/api/health` → must show `"db":true`.
   If it shows an `error`, it says why: "password authentication failed" = wrong password,
   "ENOTFOUND"/"timeout" = wrong host or you used the direct connection instead of the pooler.
2. Open the dashboard → **Reports** page → the "Cloud database" tile says **Connected**.
   Devices page → Link quality → "Cloud database: Connected · last save …".
3. Raise a purchase order on **Replenishment**, wait 3 s, then in the Supabase SQL Editor run
   `SELECT * FROM argus_open_orders;` → your PO is there.
4. Open the site on another phone or in a private window → the same PO and stock appear.

## Useful queries for the judges

```sql
SELECT * FROM argus_open_orders;                       -- open purchase orders
SELECT * FROM argus_low_stock;                         -- items at or below reorder point
SELECT po_no, name, qty, status, ordered_by FROM argus_orders ORDER BY po_no DESC;
SELECT ts, type, name, qty, after, note FROM argus_events ORDER BY ts DESC LIMIT 50;   -- ledger
SELECT sku, name, stock, unit, location FROM argus_items ORDER BY sku;
```

## How it works

The dashboard browser that is "hub" (one per site, chosen automatically) posts to `/api/ingest`:
new ledger events (by event ID, so nothing is stored twice), item stock, lots, purchase orders and a
full snapshot of the system with a version number. The database only accepts a snapshot that is
newer than the one it has, so a stale tab can never roll data back. On load, every screen asks
`/api/state` and uses the saved snapshot if it is newer than what it has; the hub waits for that
check before taking charge, so a fresh screen never overwrites saved data with the starter stock.

Do not set `ARGUS_TOKEN` unless you also store the same token in each browser
(`localStorage argus.settings` → `apiToken`); leave it unset for the hackathon.
