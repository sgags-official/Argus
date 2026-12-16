#include "inventory.h"
#include <LittleFS.h>
#include <WiFi.h>
#include <time.h>
#include "display.h"
#include "gate.h"
#include "hall.h"
#include "rfid.h"
#include "ultrasonic.h"
#include "web.h"
#include "seed.h"

const char* MODE_NAMES[4] = {"STACK", "GATE", "ROLLER", "FILL"};

Config   cfg;
Material mats[MAX_MATERIALS];
int      matCount = 0;
Event    events[MAX_EVENTS];
int      evCount = 0;
uint32_t bootCount = 0, nextSeq = 1;
char     scannedId[16] = "", trayId[16] = "", rollerId[16] = "", lastUid[24] = "";
bool     lastUidKnown = false;
uint32_t scanAt = 0;

static SemaphoreHandle_t mtx;
static bool     dirty = false;
static uint32_t dirtyAt = 0;

void lockState()   { xSemaphoreTakeRecursive(mtx, portMAX_DELAY); }
void unlockState() { xSemaphoreGiveRecursive(mtx); }
void markLedgerDirty() { if (!dirty) { dirty = true; dirtyAt = millis(); } }

#define COPY(dst, src) strlcpy(dst, (src), sizeof(dst))

// Write to a temp file, then rename: a power cut leaves the old file intact.
static bool writeJson(const char* path, JsonDocument& d) {
  String tmp = String(path) + ".tmp";
  File f = LittleFS.open(tmp, "w");
  if (!f) return false;
  size_t want = measureJson(d), got = serializeJson(d, f);
  f.close();
  if (got != want) { LittleFS.remove(tmp); return false; }
  return LittleFS.rename(tmp, path);
}

static bool readJson(const char* path, JsonDocument& d) {
  File f = LittleFS.open(path, "r");
  if (!f) return false;
  DeserializationError e = deserializeJson(d, f);
  f.close();
  return !e;
}

static int parseMode(const char* s) {
  for (int i = 0; i < 4; i++) if (!strcasecmp(s, MODE_NAMES[i])) return i;
  return -1;
}

static void normUid(char* dst, size_t n, const char* src) {
  size_t j = 0;
  for (; *src && j + 1 < n; src++)
    if (isalnum((unsigned char)*src)) dst[j++] = toupper((unsigned char)*src);
  dst[j] = 0;
}

static void fillDefinition(Material& m, JsonObjectConst o) {
  COPY(m.id, o["id"] | "");
  normUid(m.uid, sizeof(m.uid), o["uid"] | "");
  COPY(m.name, o["name"] | "");
  COPY(m.category, o["category"] | "");
  COPY(m.industry, o["industry"] | "");
  COPY(m.batch, o["batch"] | "");
  m.thickness  = o["thickness"]  | 0.0f;
  m.initialQty = o["initialQty"] | 0.0f;
  m.lengthM    = o["lengthM"]    | 0.0f;
  m.massG      = o["massG"]      | 0.0f;
  m.density    = o["density"]    | 0.0f;
  m.threshold  = o["threshold"]  | 0.0f;
  m.fillHeight = o["fillHeight"] | 0.0f;
  int md = parseMode(o["mode"] | "GATE");
  m.mode = md < 0 ? M_GATE : (Mode)md;
}

static void defToJson(const Material& m, JsonObject o) {
  o["id"] = m.id; o["uid"] = m.uid; o["name"] = m.name;
  o["category"] = m.category; o["industry"] = m.industry; o["batch"] = m.batch;
  o["thickness"] = m.thickness; o["initialQty"] = m.initialQty;
  o["lengthM"] = m.lengthM; o["massG"] = m.massG; o["density"] = m.density;
  o["mode"] = MODE_NAMES[m.mode]; o["threshold"] = m.threshold; o["fillHeight"] = m.fillHeight;
}

static void resetRuntime(Material& m) {
  m.inQty = m.outQty = m.consumedMm = 0; m.emptyMm = -1;
  m.rateLen = 0;
  m.low = m.lowAck = m.disc = m.discAck = false;
  m.measuredCount = -1; m.fillPct = 0; m.fillValid = false;
}

void materialsToJson(JsonArray a) {
  for (int i = 0; i < matCount; i++) defToJson(mats[i], a.add<JsonObject>());
}

static bool saveMaterials() {
  JsonDocument d;
  materialsToJson(d.to<JsonArray>());
  return writeJson("/materials.json", d);
}

void saveConfig() {
  JsonDocument d;
  d["ssid"] = cfg.ssid; d["pass"] = cfg.pass;
  d["circMm"] = cfg.circMm; d["magnets"] = cfg.magnets; d["rateN"] = cfg.rateN;
  writeJson("/config.json", d);
}

void eventsToJson(JsonArray a) {
  for (int i = 0; i < evCount; i++) {
    const Event& e = events[i];
    JsonObject o = a.add<JsonObject>();
    o["seq"] = e.seq; o["epoch"] = e.epoch; o["up"] = e.up; o["boot"] = e.boot;
    o["material"] = e.mat; o["type"] = e.type; o["qty"] = e.qty;
    o["unit"] = e.unit; o["source"] = e.source;
  }
}

static void saveLedger() {
  JsonDocument d;
  d["boot"] = bootCount; d["seq"] = nextSeq;
  d["tray"] = trayId; d["roller"] = rollerId;
  JsonArray a = d["mats"].to<JsonArray>();
  for (int i = 0; i < matCount; i++) {
    JsonObject o = a.add<JsonObject>();
    o["id"] = mats[i].id; o["in"] = mats[i].inQty; o["out"] = mats[i].outQty;
    o["mm"] = mats[i].consumedMm; o["empty"] = mats[i].emptyMm;
  }
  eventsToJson(d["events"].to<JsonArray>());
  if (writeJson("/ledger.json", d)) dirty = false;
  else { Serial.println("[fs] ledger save failed"); dirtyAt = millis(); }
}

void invBegin() {
  mtx = xSemaphoreCreateRecursiveMutex();
  if (!LittleFS.begin(true)) Serial.println("[fs] LittleFS mount failed");

  JsonDocument c;
  readJson("/config.json", c);
  COPY(cfg.ssid, c["ssid"] | DEFAULT_WIFI_SSID);
  COPY(cfg.pass, c["pass"] | DEFAULT_WIFI_PASS);
  cfg.circMm  = c["circMm"]  | DEFAULT_CIRC_MM;
  cfg.magnets = c["magnets"] | DEFAULT_MAGNETS;
  cfg.rateN   = c["rateN"]   | DEFAULT_RATE_N;

  JsonDocument md;
  if (!readJson("/materials.json", md) || !md.is<JsonArray>()) {
    deserializeJson(md, SEED_MATERIALS);
    Serial.println("[fs] no materials.json, loading seed data");
  }
  matCount = 0;
  for (JsonObjectConst o : md.as<JsonArrayConst>()) {
    if (matCount == MAX_MATERIALS) break;
    resetRuntime(mats[matCount]);
    fillDefinition(mats[matCount], o);
    if (mats[matCount].id[0]) matCount++;
  }
  saveMaterials();

  JsonDocument l;
  if (readJson("/ledger.json", l)) {
    bootCount = l["boot"] | 0u;
    nextSeq   = l["seq"]  | 1u;
    COPY(trayId, l["tray"] | "");
    COPY(rollerId, l["roller"] | "");
    for (JsonObjectConst o : l["mats"].as<JsonArrayConst>()) {
      Material* m = findById(o["id"] | "");
      if (!m) continue;
      m->inQty = o["in"] | 0.0f; m->outQty = o["out"] | 0.0f;
      m->consumedMm = o["mm"] | 0.0f; m->emptyMm = o["empty"] | -1.0f;
    }
    for (JsonObjectConst o : l["events"].as<JsonArrayConst>()) {
      if (evCount == MAX_EVENTS) break;
      Event& e = events[evCount++];
      e.seq = o["seq"]; e.epoch = o["epoch"]; e.up = o["up"]; e.boot = o["boot"];
      COPY(e.mat, o["material"] | ""); COPY(e.type, o["type"] | "");
      COPY(e.unit, o["unit"] | "");    COPY(e.source, o["source"] | "");
      e.qty = o["qty"] | 0.0f;
    }
  }
  bootCount++;

  // Default tray / roller material = first one of the right mode.
  for (int i = 0; i < matCount; i++) {
    if (!findById(trayId) && mats[i].mode == M_STACK) COPY(trayId, mats[i].id);
    if (!findById(rollerId) && mats[i].mode == M_ROLLER) COPY(rollerId, mats[i].id);
  }
  saveLedger();
}

Material* findById(const char* id) {
  if (!id || !*id) return nullptr;
  for (int i = 0; i < matCount; i++) if (!strcmp(mats[i].id, id)) return &mats[i];
  return nullptr;
}

Material* findByUid(const char* uid) {
  if (!uid || !*uid) return nullptr;
  for (int i = 0; i < matCount; i++) if (!strcmp(mats[i].uid, uid)) return &mats[i];
  return nullptr;
}

Material* scannedMaterial() {
  if (!scannedId[0]) return nullptr;
  if (millis() - scanAt > SCAN_VALID_MS) { scannedId[0] = 0; return nullptr; }
  return findById(scannedId);
}

void addEvent(const char* mat, const char* type, float qty, const char* unit, const char* source) {
  if (evCount == MAX_EVENTS) {
    memmove(events, events + 1, sizeof(Event) * (MAX_EVENTS - 1));
    evCount--;
  }
  Event& e = events[evCount++];
  e.seq = nextSeq++;
  time_t t = time(nullptr);
  e.epoch = t > 1700000000 ? (uint32_t)t : 0;
  e.up = millis() / 1000; e.boot = bootCount; e.qty = qty;
  COPY(e.mat, mat); COPY(e.type, type); COPY(e.unit, unit); COPY(e.source, source);
  markLedgerDirty();
}

void onTag(const char* uid) {
  COPY(lastUid, uid);
  Material* m = findByUid(uid);
  lastUidKnown = m != nullptr;
  if (!m) {
    scannedId[0] = 0;
    addEvent(uid, "UNREG", 0, "", "RFID");
    displayToast("UNREGISTERED", uid);
    beep(3, 60, 60);
    return;
  }
  COPY(scannedId, m->id);
  scanAt = millis();
  if (m->mode == M_STACK || m->mode == M_FILL) {
    if (strcmp(trayId, m->id)) { COPY(trayId, m->id); ultrasonicReset(); markLedgerDirty(); }
  } else if (m->mode == M_ROLLER) {
    if (strcmp(rollerId, m->id)) { hallEndSession(); COPY(rollerId, m->id); markLedgerDirty(); }
  }
  displayToast(m->name, "tag accepted");
  beep(1, 80, 0);
}

void addRateSample(Material* m, float qty) {
  int n = constrain(cfg.rateN, 2, MAX_RATE);
  while (m->rateLen >= n) {
    memmove(m->rateT, m->rateT + 1, sizeof(uint32_t) * (m->rateLen - 1));
    memmove(m->rateQ, m->rateQ + 1, sizeof(float) * (m->rateLen - 1));
    m->rateLen--;
  }
  m->rateT[m->rateLen] = millis();
  m->rateQ[m->rateLen] = qty;
  m->rateLen++;
}

bool applyGate(Material* m, bool isIn, const char* source) {
  const char* type = isIn ? "IN" : "OUT";
  if (!m || (m->mode != M_STACK && m->mode != M_GATE)) {
    addEvent(m ? m->id : "-", "UNASSIGNED", 1, type, source);
    displayToast(m ? "WRONG MODE" : "SCAN A TAG", "event not counted");
    beep(2, 250, 100);
    return false;
  }
  if (isIn) m->inQty += 1;
  else { m->outQty += 1; addRateSample(m, 1); }
  addEvent(m->id, type, 1, "pcs", source);
  displayToast(isIn ? "IN  +1" : "OUT  -1", m->name);
  beep(1, 40, 0);
  return true;
}

float currentStock(const Material* m) {
  switch (m->mode) {
    case M_ROLLER: return m->lengthM - m->consumedMm / 1000.0f;   // metres
    case M_FILL:   return m->fillPct;                             // percent
    default:       return m->initialQty + m->inQty - m->outQty;   // pieces
  }
}

long depletionSec(const Material* m) {
  if (m->mode == M_FILL || m->rateLen < 2) return -1;
  float used = 0;                       // the first sample only marks the start time
  for (int i = 1; i < m->rateLen; i++) used += m->rateQ[i];
  float span = (m->rateT[m->rateLen - 1] - m->rateT[0]) / 1000.0f;
  if (span < 1 || used <= 0) return -1;
  float stock = currentStock(m);
  if (stock <= 0) return 0;
  return (long)(stock / (used / span));
}

static void updateAlerts() {
  for (int i = 0; i < matCount; i++) {
    Material& m = mats[i];
    bool low;
    if (m.mode == M_FILL) low = m.fillValid && m.threshold > 0 && m.fillPct >= m.threshold;
    else                  low = currentStock(&m) <= m.threshold;
    if (low && !m.low) { m.lowAck = false; beep(3, 200, 150); }
    m.low = low;

    bool disc = m.disc;
    if (m.mode != M_STACK || m.emptyMm < 0) disc = false;
    else if (!strcmp(m.id, trayId) && m.measuredCount >= 0)
      disc = fabsf(m.measuredCount - currentStock(&m)) >= 1;
    if (disc && !m.disc) { m.discAck = false; beep(2, 400, 150); }
    m.disc = disc;
  }
}

void ackAlerts(const char* id) {
  for (int i = 0; i < matCount; i++) {
    if (id && *id && strcmp(mats[i].id, id)) continue;
    if (mats[i].low)  mats[i].lowAck = true;
    if (mats[i].disc) mats[i].discAck = true;
  }
  beepStop();
}

bool upsertMaterial(JsonObjectConst o, String& err) {
  Material in;
  resetRuntime(in);
  fillDefinition(in, o);
  if (!in.id[0])   { err = "Material ID is required"; return false; }
  for (const char* p = in.id; *p; p++)
    if (!isalnum((unsigned char)*p) && *p != '-' && *p != '_') { err = "ID: letters, digits, - and _ only"; return false; }
  if (!in.name[0]) { err = "Name is required"; return false; }
  if (parseMode(o["mode"] | "") < 0) { err = "Invalid mode"; return false; }
  if (in.mode == M_STACK && in.thickness <= 0) { err = "STACK needs thickness > 0"; return false; }
  if (in.mode == M_FILL && in.fillHeight <= 0) { err = "FILL needs full height > 0"; return false; }
  if (in.mode == M_ROLLER && in.lengthM <= 0)  { err = "ROLLER needs length > 0"; return false; }
  Material* byUid = findByUid(in.uid);
  if (byUid && strcmp(byUid->id, in.id)) { err = String("UID already belongs to ") + byUid->id; return false; }

  Material* m = findById(in.id);
  if (m) {                                   // edit: keep ledger values
    in.inQty = m->inQty; in.outQty = m->outQty;
    in.consumedMm = m->consumedMm; in.emptyMm = m->emptyMm;
    *m = in;
  } else {
    if (matCount == MAX_MATERIALS) { err = "Registry is full"; return false; }
    mats[matCount++] = in;
  }
  if (!findById(trayId) && in.mode == M_STACK) COPY(trayId, in.id);
  if (!findById(rollerId) && in.mode == M_ROLLER) COPY(rollerId, in.id);
  ultrasonicReset();
  markLedgerDirty();
  if (!saveMaterials()) { err = "Flash write failed"; return false; }
  return true;
}

bool deleteMaterial(const char* id) {
  Material* m = findById(id);
  if (!m) return false;
  int i = m - mats;
  if (!strcmp(rollerId, id)) { hallEndSession(); rollerId[0] = 0; }
  if (!strcmp(trayId, id)) trayId[0] = 0;
  if (!strcmp(scannedId, id)) scannedId[0] = 0;
  memmove(mats + i, mats + i + 1, sizeof(Material) * (matCount - i - 1));
  matCount--;
  markLedgerDirty();
  return saveMaterials();
}

void stateToJson(JsonDocument& d) {
  d["up"] = millis() / 1000;
  time_t t = time(nullptr);
  d["epoch"] = t > 1700000000 ? (uint32_t)t : 0;
  d["ip"] = webIp();
  d["ap"] = webIsAp();
  d["rfidOk"] = rfidOk();
  d["gate"] = gateStateName();
  d["gateFault"] = gateLastFault();
  d["lastUid"] = lastUid;
  d["lastUidKnown"] = lastUidKnown;
  d["regUid"] = rfidRegisteredUid();
  d["regArmed"] = rfidRegisterArmed();

  Material* s = scannedMaterial();
  d["scanned"] = s ? s->id : "";
  d["scanLeft"] = s ? (SCAN_VALID_MS - (millis() - scanAt)) / 1000 : 0;
  d["tray"] = trayId;
  d["roller"] = rollerId;

  JsonObject u = d["us"].to<JsonObject>();
  const UsResult& r = ultrasonicResult();
  u["valid"] = r.valid; u["distMm"] = r.distMm; u["spreadMm"] = r.spreadMm;
  u["heightMm"] = r.heightMm; u["count"] = r.count; u["residualMm"] = r.residualMm;
  u["conf"] = r.ok ? "OK" : "UNCERTAIN"; u["tared"] = r.tared; u["pct"] = r.pct;

  JsonObject h = d["hall"].to<JsonObject>();
  h["pulses"] = hallSessionPulses(); h["circMm"] = cfg.circMm; h["magnets"] = cfg.magnets;

  d["rateN"] = cfg.rateN;
  d["ssid"] = cfg.ssid;
  d["evSeq"] = nextSeq;

  JsonArray a = d["materials"].to<JsonArray>();
  for (int i = 0; i < matCount; i++) {
    Material& m = mats[i];
    JsonObject o = a.add<JsonObject>();
    defToJson(m, o);
    o["current"] = currentStock(&m);
    o["in"] = m.inQty; o["out"] = m.outQty; o["consumedMm"] = m.consumedMm;
    o["low"] = m.low; o["lowAck"] = m.lowAck; o["disc"] = m.disc; o["discAck"] = m.discAck;
    o["measured"] = m.measuredCount; o["fillValid"] = m.fillValid;
    o["depletion"] = depletionSec(&m);
  }

  JsonArray g = d["gateEvents"].to<JsonArray>();
  int shown = 0;
  for (int i = evCount - 1; i >= 0 && shown < 8; i--) {
    const Event& e = events[i];
    if (strcmp(e.type, "IN") && strcmp(e.type, "OUT") && strcmp(e.type, "UNASSIGNED")) continue;
    JsonObject o = g.add<JsonObject>();
    o["epoch"] = e.epoch; o["up"] = e.up; o["boot"] = e.boot; o["material"] = e.mat;
    o["type"] = e.type; o["source"] = e.source;
    shown++;
  }
}

void invLoop() {
  static uint32_t last = 0;
  if (millis() - last >= 200) { last = millis(); updateAlerts(); }
  if (dirty && millis() - dirtyAt >= 1500) saveLedger();
}
