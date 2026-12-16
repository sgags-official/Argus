#include "hall.h"
#include <Arduino.h>
#include "config.h"
#include "inventory.h"
#include "display.h"

static volatile uint32_t isrPulses = 0, lastEdgeUs = 0;

static void IRAM_ATTR onFall() {
  uint32_t t = micros();
  if (t - lastEdgeUs >= HALL_GLITCH_US) { isrPulses++; lastEdgeUs = t; }
}

static uint32_t seen = 0, sessionPulses = 0, lastMoveAt = 0;
static float    sessionMm = 0;

uint32_t hallSessionPulses() { return sessionPulses; }

void hallBegin() {
  pinMode(PIN_HALL, INPUT);                        // external 10k pull-up
  attachInterrupt(digitalPinToInterrupt(PIN_HALL), onFall, FALLING);
}

void hallEndSession() {
  Material* m = findById(rollerId);
  if (m && sessionMm > 0) {
    addEvent(m->id, "USE", sessionMm / 1000.0f, "m", "HALL");
    addRateSample(m, sessionMm / 1000.0f);
  }
  sessionMm = 0; sessionPulses = 0;
}

void hallLoop() {
  uint32_t p = isrPulses, n = p - seen;
  uint32_t now = millis();
  if (n) {
    seen = p;
    Lock l;
    Material* m = findById(rollerId);
    if (m && m->mode == M_ROLLER) {
      float mm = n * cfg.circMm / max(cfg.magnets, 1);
      m->consumedMm += mm;
      sessionMm += mm; sessionPulses += n;
      lastMoveAt = now;
      markLedgerDirty();
    }
  }
  if (sessionMm > 0 && now - lastMoveAt >= ROLLER_IDLE_MS) {
    Lock l;
    hallEndSession();
  }
}

bool hallResetRoller() {
  Material* m = findById(rollerId);
  if (!m) return false;
  hallEndSession();
  m->consumedMm = 0; m->rateLen = 0;
  addEvent(m->id, "RESET", 0, "m", "WEB");
  return true;
}

bool hallSimulate(float mm) {
  Material* m = findById(rollerId);
  if (!m) return false;
  m->consumedMm += mm;
  addEvent(m->id, "USE", mm / 1000.0f, "m", "SIM");
  addRateSample(m, mm / 1000.0f);
  return true;
}
