// ARGUS - Identify. Monitor. Trace.
// Industrial inventory + material traceability on an ESP32-C3 (PCB Cupid GLYPH C3).
#include "config.h"
#include "inventory.h"
#include "rfid.h"
#include "gate.h"
#include "ultrasonic.h"
#include "hall.h"
#include "display.h"
#include "web.h"

void setup() {
  Serial.begin(115200);
  invBegin();          // LittleFS, config, registry, ledger
  displayBegin();      // OLED, button, buzzer
  rfidBegin();
  gateBegin();
  ultrasonicBegin();
  hallBegin();
  webBegin();
  beep(1, 120, 0);
}

void loop() {
  rfidLoop();
  gateLoop();
  ultrasonicLoop();
  hallLoop();
  invLoop();
  displayLoop();
  webLoop();
  yield();
}
