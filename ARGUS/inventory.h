// Material registry, ledger, event log, alerts, persistence.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include "config.h"

enum Mode : uint8_t { M_STACK, M_GATE, M_ROLLER, M_FILL };
extern const char* MODE_NAMES[4];

constexpr int MAX_MATERIALS = 16;
constexpr int MAX_EVENTS    = 100;
constexpr int MAX_RATE      = 20;

struct Material {
  // registry (materials.json)
  char id[16], uid[24], name[32], category[20], industry[20], batch[20];
  float thickness, initialQty, lengthM, massG, density, threshold, fillHeight;
  Mode mode;
  // ledger (ledger.json)
  float inQty, outQty, consumedMm, emptyMm;   // emptyMm < 0 = not tared
  // runtime only
  uint32_t rateT[MAX_RATE]; float rateQ[MAX_RATE]; uint8_t rateLen;
  bool low, lowAck, disc, discAck;
  int  measuredCount; float fillPct; bool fillValid;
};

struct Event {
  uint32_t seq, epoch, up, boot;
  char mat[16], type[11], unit[6], source[8];
  float qty;
};

struct Config {
  char ssid[33], pass[65];
  float circMm;
  int magnets, rateN;
};

extern Config    cfg;
extern Material  mats[MAX_MATERIALS];
extern int       matCount;
extern Event     events[MAX_EVENTS];
extern int       evCount;
extern uint32_t  bootCount;
extern char      scannedId[16], trayId[16], rollerId[16], lastUid[24];
extern bool      lastUidKnown;
extern uint32_t  scanAt;

void      lockState();
void      unlockState();
struct Lock { Lock() { lockState(); } ~Lock() { unlockState(); } };

void      invBegin();
void      invLoop();
Material* findById(const char* id);
Material* findByUid(const char* uid);
Material* scannedMaterial();                 // nullptr once the 20 s window expires
void      onTag(const char* uid);
void      addEvent(const char* mat, const char* type, float qty, const char* unit, const char* source);
bool      applyGate(Material* m, bool isIn, const char* source);
void      addRateSample(Material* m, float qty);
float     currentStock(const Material* m);
long      depletionSec(const Material* m);   // -1 = not enough data
bool      upsertMaterial(JsonObjectConst o, String& err);
bool      deleteMaterial(const char* id);
void      saveConfig();
void      markLedgerDirty();
void      ackAlerts(const char* id);
void      stateToJson(JsonDocument& d);
void      materialsToJson(JsonArray a);
void      eventsToJson(JsonArray a);
