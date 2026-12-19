# ARGUS v3 · Inventory and material traceability

Developed by Team 64 **electron-4s** · PCB Cupid Hardware Hackathon 4.0 · Problem Statement 02.

A static web app (no build step) that talks to the ARGUS ESP32-C3 controller over MQTT,
with an optional Vercel + PostgreSQL backend for long-term history.

## Pages

| Section | Page | What it does |
|---|---|---|
| Monitor | Overview | KPIs, alerts, live radar |
| | Factory floor | Live plan: receiving dock, conveyor with IR gate, smart tray, filament, controller, every storage location coloured by stock |
| | Conveyor line | Production runs, takt loss, belt and motor speed, QC reject, OEE |
| | Smart tray | RFID tag, ultrasonic stack count, reconciliation |
| | Filament spools | Hall-wheel usage, storage climate (DHT11) |
| | Camera counter | Phone camera counting (camera.html) |
| Inventory | Materials | Every SKU, admin edits |
| | Batches and genealogy | Lots (FIFO), parent/child tree, book vs lots vs count reconciliation |
| | Traceability ledger | Every movement with event ID (`EV-…`), lots, station |
| | Replenishment | Alerts and purchase orders (anyone can order, admin receives) |
| Insights | Analytics | OEE (A×P×Q), daily output, consumption trend + 7-day forecast, predictive reorder points |
| | Reports | Excel workbook, PDF report, ledger CSV, automated alert rules |
| System | Devices | Diagnostics and fault detection, sensor trends, calibration, link quality |
| | Admin | Password `team64`. Stock, tags, line, filament, simulator, system. **Demo mode** button in the header |

## Architecture

- `js/core.js` – state, MQTT, hub election (one browser processes events; others view), op queue that
  survives offline/no-hub periods (`localStorage argus.opq`), hooks.
- `js/engine.js` – lots and FIFO consumption, BOM, genealogy, daily history, forecast (EWMA + safety
  stock `1.65·σ·√L`), OEE, run history, auto reconciliation, diagnostics, cloud sync, demo mode.
- `js/floor.js`, `analytics.js`, `trace.js`, `reports.js` – pages. `js/ui.js` – shell and older pages.
- `js/vendor/` – MQTT.js, SheetJS, jsPDF (+autotable), TF.js/COCO-SSD for the camera page.

Topics under prefix (default `argus/team64`): `status`, `telemetry`, `event`, `edge`, `cmd`,
`state` (retained), `op`, `hub` (retained), `vision`. Unchanged from v2, so old firmware still works.

Run rules: both IR beams = 1 item IN. Each takt window with no item = 1 lost. **Expected = tracked + lost.**
A belt stop pauses the run and the loss timer.

## Demo mode

Admin → Demo mode. Starts the simulated board and a run, then adds QC rejects, manual consumption,
demand spikes that trigger low-stock alerts, and purchase orders that are received 40 s later.
Every page fills with realistic data. Press again to stop. Pill shows "Demo mode · simulated board".

## Main database (PostgreSQL)

Step-by-step Supabase guide: **DATABASE-SETUP.md**. Database file: **db/schema.sql**.
Endpoints (Vercel functions, `pg` driver; Supabase transaction pooler, or any PostgreSQL): `GET /api/health`, `GET /api/state?prefix=`,
`POST /api/ingest` (events, items, lots, purchase orders, full snapshot), `GET /api/history`.
The site still works without a database.

## Tests

```
npm install
npm test        # engine tests (vm sandbox) + API tests without a database
TEST_DATABASE_URL=postgres://user:pw@localhost:5432/argus node tests/api.mjs   # real save/restore round trip
DATABASE_URL=postgres://... npm run dev    # local server with the API on http://localhost:8090
```

## Firmware

`argus-firmware/argus_v1_4_live/argus_v1_4_live.ino` (v1.4.1): 1 ms IR integrator, 32-event RAM buffer
flushed on reconnect, fault list in telemetry (`ir_a_stuck`, `us_noecho`, `rfid_missing`, `dht_fail`…),
`cmd cfg {ir_ms, pass_ms, us_off, us_tc}` for calibration from the Devices page.

## Themes (v4)

Three themes, picked from the leaf/sun/moon button in the top bar: **Natural** (default: warm stone,
forest green, clay and ochre, flat fills, Fira Sans/Fira Code served from `fonts/`), **Light** and **Dark**.
The choice is saved per browser. Fira fonts: SIL Open Font License 1.1 (Mozilla / Carrois).
