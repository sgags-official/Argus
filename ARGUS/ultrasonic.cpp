// Non-blocking HC-SR04: echo width is timed in an interrupt, one ping every 70 ms.
#include "ultrasonic.h"
#include <Arduino.h>
#include "config.h"
#include "inventory.h"

static volatile uint32_t riseUs = 0, widthUs = 0;
static volatile bool     echoDone = false;

static void IRAM_ATTR onEcho() {
  uint32_t t = micros();
  if (digitalRead(PIN_ECHO)) riseUs = t;
  else if (riseUs) { widthUs = t - riseUs; riseUs = 0; echoDone = true; }
}

static float    buf[US_SAMPLES];
static int      nValid = 0, nPings = 0;
static bool     waiting = false;
static uint32_t pingAt = 0;
static UsResult res = {};
static int      lastCount = -1, sameCount = 0;

const UsResult& ultrasonicResult() { return res; }

void ultrasonicReset() {
  nValid = nPings = 0;
  lastCount = -1; sameCount = 0;
  res = {};
  for (int i = 0; i < matCount; i++) { mats[i].measuredCount = -1; mats[i].fillValid = false; }
}

void ultrasonicBegin() {
  pinMode(PIN_TRIG, OUTPUT);
  digitalWrite(PIN_TRIG, LOW);
  pinMode(PIN_ECHO, INPUT);
  attachInterrupt(digitalPinToInterrupt(PIN_ECHO), onEcho, CHANGE);
}

static void evaluate() {
  if (nValid < 5) { res.valid = false; res.ok = false; return; }
  for (int i = 1; i < nValid; i++) {               // insertion sort
    float v = buf[i]; int j = i - 1;
    while (j >= 0 && buf[j] > v) { buf[j + 1] = buf[j]; j--; }
    buf[j + 1] = v;
  }
  res.valid    = true;
  res.distMm   = buf[nValid / 2];
  res.spreadMm = buf[nValid * 3 / 4] - buf[nValid / 4];   // interquartile spread = noise
  res.tared = false; res.ok = false; res.count = 0;
  res.heightMm = res.residualMm = res.pct = 0;

  Material* m = findById(trayId);
  if (!m || m->emptyMm < 0) return;
  res.tared    = true;
  res.heightMm = m->emptyMm - res.distMm;
  float h = res.heightMm < 0 ? 0 : res.heightMm;

  if (m->mode == M_FILL) {
    res.pct = constrain(100.0f * h / m->fillHeight, 0.0f, 100.0f);
    res.ok  = res.spreadMm < 10;
    if (res.ok) { m->fillPct = res.pct; m->fillValid = true; }
  } else if (m->mode == M_STACK) {
    res.count      = (int)lroundf(h / m->thickness);
    res.residualMm = fabsf(h - res.count * m->thickness);
    res.ok = res.residualMm < 0.3f * m->thickness && res.spreadMm < m->thickness;
    // Only feed the discrepancy check after 3 confident, identical results in a row.
    if (res.ok && res.count == lastCount) sameCount++;
    else { sameCount = res.ok ? 1 : 0; lastCount = res.ok ? res.count : -1; }
    if (sameCount >= 3) m->measuredCount = res.count;
  }
}

void ultrasonicLoop() {
  uint32_t now = millis();
  if (waiting && echoDone) {
    float mm = widthUs * 0.1715f;                  // 343 m/s, there and back
    if (mm >= US_MIN_MM && mm <= US_MAX_MM) buf[nValid++] = mm;
    waiting = false; nPings++;
  } else if (waiting && now - pingAt >= US_PING_GAP_MS) {
    waiting = false; nPings++;                     // no echo
  }

  if (nPings >= US_SAMPLES) {
    Lock l;
    evaluate();
    nValid = nPings = 0;
  }

  if (!waiting && now - pingAt >= US_PING_GAP_MS && digitalRead(PIN_ECHO) == LOW) {
    echoDone = false; riseUs = 0;
    digitalWrite(PIN_TRIG, HIGH);
    delayMicroseconds(10);
    digitalWrite(PIN_TRIG, LOW);
    pingAt = now; waiting = true;
  } else if (!waiting && now - pingAt >= 500) {
    pingAt = now; nPings++;                        // echo stuck high: count as a miss
  }
}

bool ultrasonicTare() {
  Material* m = findById(trayId);
  if (!m || !res.valid) return false;
  m->emptyMm = res.distMm;
  addEvent(m->id, "TARE", res.distMm, "mm", "WEB");
  ultrasonicReset();
  return true;
}
