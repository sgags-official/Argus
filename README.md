# ARGUS
**Identify. Monitor. Trace.** Industrial inventory and material traceability on an ESP32-C3. Hardware Hackathon 4.0, PS02.

## 1. Architecture

```
 RC522 ──────► rfid ────────┐  "which material?"
 IR-A, IR-B ─► gate ────────┤  "in or out?"
 HC-SR04 ────► ultrasonic ──┼──►  inventory  ──► LittleFS (registry, ledger, config)
 DRV5032 ────► hall ────────┘   ledger, alerts,
                               discrepancy, ETA
                                     │
                          ┌──────────┴──────────┐
                       display                 web
                 OLED, button, buzzer    REST + WebSocket
                                               │
                                     phone / laptop browser
```

- Sensor modules only sense. All stock maths and alerts live in `inventory`.
- The IR gate is sampled by a 2 ms `esp_timer` and posts results to a queue, so RFID or OLED work can't make it miss a box.
- The HC-SR04 echo and the Hall sensor are interrupt-driven. No `delay()` anywhere in the firmware loop.
- State shared with the async web server is guarded by one recursive mutex.
- LittleFS writes go to a temp file and are renamed into place. Ledger saves are batched (1.5 s).

### Files
```
ARGUS/                 open ARGUS.ino in Arduino IDE
  ARGUS.ino            setup + loop
  config.h             pins and tunables
  rfid.*               RC522
  gate.*, gate_logic.h direction state machine
  ultrasonic.*         median of 9, tare, count / fill %
  hall.*               roller pulses -> length
  inventory.*          registry, ledger, events, alerts, persistence
  display.*            OLED pages, button, buzzer
  web.*                Wi-Fi, mDNS, REST, WebSocket
  web_page.h           the dashboard, in PROGMEM (generated)
  seed.h               4 demo materials
web/index.html         dashboard source
web/make_header.py     rerun after editing index.html
seed/materials.json    readable copy of the seed data
tests/                 one sketch per sensor module
```

## 2. Arduino IDE setup

1. **File > Preferences > Additional boards manager URLs**
   `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
2. **Boards Manager**: install **esp32 by Espressif Systems, 3.3.5**. Pick this version, not 4.x.
3. **Library Manager**, install these versions:

   | Library | Author | Version |
   |---|---|---|
   | MFRC522 | GithubCommunity (miguelbalboa) | 1.4.12 |
   | Adafruit SSD1306 | Adafruit | 2.5.15 |
   | Adafruit GFX Library | Adafruit | 1.12.1 |
   | Adafruit BusIO | Adafruit | 1.17.4 |
   | ESP Async WebServer | ESP32Async | 3.11.2 |
   | Async TCP | ESP32Async | 3.4.10 |
   | ArduinoJson | Benoit Blanchon | 7.4.3 |

   There are several forks of the two async libraries. Take the **ESP32Async** ones.
4. **Tools** menu:
   - Board: **ESP32C3 Dev Module**
   - USB CDC On Boot: **Enabled** (otherwise Serial Monitor is blank)
   - Partition Scheme: **Huge APP (3MB No OTA/1MB SPIFFS)**
   - Erase All Flash Before Sketch Upload: **Disabled** (otherwise every upload wipes the ledger)
5. Upload. If the port doesn't appear: hold BOOT, tap RESET, release BOOT, upload again.

No filesystem upload step is needed. The page is in the firmware and the seed data is written on first boot.

### Opening the dashboard
- **No Wi-Fi configured (default):** join the open network `ARGUS-Setup`, open `http://192.168.4.1`. The phone will say "no internet"; stay connected.
- **With Wi-Fi:** enter a 2.4 GHz hotspot under Settings. After the reboot, open `http://argus.local` or the IP shown on OLED page 1. If it can't connect in 15 s it falls back to `ARGUS-Setup`.
- NTP timestamps need STA mode with internet. Otherwise events show `boot N +hh:mm:ss`.
- Some Android phones don't resolve `.local`. Use the IP.

## 3. Test each sensor first

Upload in this order, Serial Monitor at 115200. Don't move on until the current one passes. Each file states its pass condition at the top.

| Sketch | Check | If it fails |
|---|---|---|
| `tests/1_oled_button_buzzer` | counter on OLED, beep per press | SDA 4 / SCL 5, address 0x3C |
| `tests/2_rfid` | version 0x91/0x92, UID on tap | 0x00 or 0xFF: SPI wiring or 3V3 |
| `tests/3_ir_gate` | IN, OUT, ABORT, TIMEOUT | turn the pot on each IR module; check active LOW |
| `tests/4_ultrasonic` | stable median, note the "wander" | 5V supply, common GND, echo divider |
| `tests/5_hall` | 10 slow turns = 10 pulses | magnet distance, try slower |

## 4. How it behaves

- Scan a tag, then you have **20 s** to pass items through the gate. A gate event with no valid scan is logged as `UNASSIGNED` and not counted.
- Scanning a STACK or FILL tag makes it the **tray** material. Scanning a ROLLER tag makes it the **roller** material. Both stick until another one is scanned.
- Tare is stored per material.
- Mismatch is checked only after three confident, identical stack readings (about 2 s), so noise doesn't raise it.
- For FILL materials the threshold means "alert when the bin reaches this %". FILL also has one extra field, **full height (mm)**, since a percentage needs a 100% point.
- Depletion uses the last N consumption events since boot and needs at least two.

### API
| Method | Path | |
|---|---|---|
| GET | `/api/state` | everything the dashboard shows |
| GET | `/api/materials` | registry |
| POST | `/api/materials` | add or edit (JSON body) |
| DELETE | `/api/materials?id=X` | delete |
| GET | `/api/events` | last 100 events |
| POST | `/api/tare` | tare the tray |
| POST | `/api/roller/reset` | new spool |
| POST | `/api/register` | capture the next UID |
| POST | `/api/ack?id=X` | acknowledge (omit `id` for all) |
| POST | `/api/simulate?type=IN&id=X` | `IN`, `OUT`, `USE` |
| POST | `/api/config` | roller settings, Wi-Fi |
| WS | `/ws` | state pushed every 500 ms |

## 5. Web page

Edit `web/index.html`, run `python3 web/make_header.py`, re-upload. No external assets.

## 6. Seed data

| ID | Material | Mode | Starts at | Alert |
|---|---|---|---|---|
| ACR-3 | Acrylic sheet 3 mm | STACK | 10 sheets | at 3 or fewer |
| PCB-07 | PCB batch 07 | GATE | 8 boards | at 3 or fewer |
| PLA-175 | PLA filament 1.75 mm | ROLLER | 10 m, 29.8 g, 2.98 g/m | at 3 m or less |
| SCRAP-1 | Scrap bin | FILL | 150 mm = 100% | at 80% full |

UIDs start empty. Assign your tags: **Edit** a material > **Scan** > tap the tag > **Save**.

## 7. Demo script (3 minutes)

**Before you go on**
- Four tags assigned. PCB-07 at 8, no alerts showing.
- Tape acrylic into 15 mm bundles (5 sheets each). Edit ACR-3: thickness `15`, initial qty = bundles you will place. See "Known limits" for why.
- Scan ACR-3, empty the tray, **Tare**, put the bundles on, confirm `MATCH`.
- Measure your roller's circumference and enter it in Settings.
- Phone or laptop on the dashboard, dot not red.

| Time | Do | Say |
|---|---|---|
| 0:00 | Point at dashboard | "Factories know what they bought. They often don't know what's on the floor right now. ARGUS answers that with one ESP32 and about five cheap sensors. No cloud, no camera, no AI." |
| 0:20 | Scan PCB-07 | "Identify. The tag tells us the material, batch and how it should be measured." |
| 0:35 | Pass 5 boards OUT, one by one | "Monitor. Two IR beams give direction, so out is out and in is in. Watch the stock." *(buzzer at 3)* "It crossed the reorder point: buzzer, OLED, dashboard. And from the rate, it estimates when we run out." |
| 1:15 | Acknowledge. Scan ACR-3. Lift one bundle off the tray **without** using the gate | "Now the interesting case. Someone takes material without logging it. The ledger says nothing happened. The height sensor disagrees." *(MISMATCH)* "Two independent measurements, so we catch it." |
| 1:55 | Scan PLA-175, turn the roller slowly 6-8 times | "Continuous material. Length is measured from rotations. Mass is calculated from density, so we label it estimated. We don't claim what we didn't measure." |
| 2:25 | Filter history, Export CSV | "Trace. Every movement, with material, time and which sensor saw it, exportable for an audit." |
| 2:40 | Unplug, replug, reload | "And if power fails, the ledger is still here. All of it lives on the device." |
| 3:00 | | "ARGUS. Identify, monitor, trace." |

**If a sensor dies on stage:** use *Demo mode > Simulate*. Events are tagged `SIM`; say so to the judges.
The reboot takes a few seconds and in AP mode the phone may need to rejoin. Rehearse it, or cut it.

## 8. Test checklist

- [ ] Boots with a short beep, OLED shows page 1
- [ ] Button cycles all 5 OLED pages
- [ ] Dashboard loads on phone and laptop, dot turns green
- [ ] Unknown tag shows UNREGISTERED on OLED and web
- [ ] Scan to register fills in the UID
- [ ] Add, edit and delete a material
- [ ] A then B increments stock; B then A decrements it
- [ ] Backing out of the gate changes nothing
- [ ] Standing in the gate over 3 s shows a timeout
- [ ] Gate event more than 20 s after a scan is UNASSIGNED
- [ ] Tare, then add bundles: count follows, badge shows OK
- [ ] Remove a bundle without the gate: MISMATCH within ~5 s
- [ ] Put it back: MISMATCH clears
- [ ] SCRAP-1: tare empty, fill past 80%: BIN FULL
- [ ] 10 slow roller turns = 10 x circumference on the dashboard
- [ ] Reset roller returns used length to 0
- [ ] Low stock: buzzer + OLED page 5 + alerts card
- [ ] Acknowledge silences the alert
- [ ] Two or more OUT events produce a depletion estimate
- [ ] History filters work, CSV opens in Sheets/Excel
- [ ] Power cycle: stock, registry, tare and history are unchanged
- [ ] Wrong Wi-Fi password: falls back to ARGUS-Setup within ~15 s

## 9. Known limits and things I'm not sure about

1. **3 mm sheets on an HC-SR04 is marginal.** The sensor's quoted resolution is about 3 mm, the same as one sheet. A median helps with jitter but can't create resolution. Expect UNCERTAIN or off-by-one. For the demo use 10-15 mm units. If you must count single 3 mm sheets, a VL6180X is a better bet (still test it, clear acrylic is hard for optical sensors).
2. **The DRV5032 is slow.** Most variants sample at 20 Hz (up to 75 ms between samples) and the FB at 5 Hz. The magnet must be in range for longer than a sample, and out of range for longer than one, or pulses are lost. Turn the roller slowly, check the suffix on your part, and find your speed limit with test 5.
3. **GPIO21 is UART0 TX.** The boot ROM can drive it as an output for a moment at reset, against your echo divider. Make sure there is at least 1k between the sensor's 5 V echo output and the pin (a normal divider's top resistor does this). Never wire echo to it directly.
4. **GPIO2, 8 and 9 are strapping pins.** If the board won't boot or flash with everything connected, disconnect HC-SR04 TRIG (2) and RC522 CS (8) and retry. If that fixes it, it's a pull-up/pull-down issue on that line.
5. **I assumed an active buzzer** (beeps on DC). A passive one will only click. Also put a 10k from the SI2302 gate to GND so it stays quiet during boot.
6. **The gate needs items longer than the gap between the two IR sensors**, because both must be blocked at once. Mount them closer than your smallest PCB.
7. **No GLYPH-specific board profile was used.** This is built as a generic ESP32-C3 Dev Module with your pin numbers. Check that the GLYPH breaks out all of them as GPIO numbers and doesn't have an onboard LED or other load on one.
8. **The AP and API have no password.** Fine for a hackathon table, not for a factory.

## 10. What was verified before this was sent

- Firmware and all five test sketches compile for ESP32-C3 (core 3.3.5, library versions above). Firmware uses 39% of the Huge APP partition.
- The gate state machine was run against 10 sequences: in, out, single sensor, back-out, mid-way reversal, simultaneous trigger, timeout, glitch, two boxes, retrigger during lockout.
- The dashboard was run in Chrome against a mock API at laptop and phone widths: buttons, scan-to-register, filter, CSV export.
- **Not tested: anything on physical hardware**, including sensor readings, the WebSocket on the device and reboot persistence. That's what sections 3 and 8 are for.
