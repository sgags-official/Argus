// TEST 3: IR gate, using the same state machine as the firmware.
// PASS: A then B prints IN, B then A prints OUT, backing out prints ABORT,
//       standing in the gate for more than 3 s prints TIMEOUT.
#include "gate_logic.h"
GateLogic g;
int ins = 0, outs = 0;
uint32_t lastSample = 0, lastPrint = 0;

void setup() {
  Serial.begin(115200);
  pinMode(3, INPUT_PULLUP);
  pinMode(20, INPUT_PULLUP);
}

void loop() {
  uint32_t now = millis();
  if (now - lastSample < 2) return;
  lastSample = now;
  bool a = digitalRead(3) == LOW, b = digitalRead(20) == LOW;
  switch (g.update(a, b, now)) {
    case GR_IN:      Serial.printf(">>> IN   (in=%d out=%d)\n", ++ins, outs); break;
    case GR_OUT:     Serial.printf(">>> OUT  (in=%d out=%d)\n", ins, ++outs); break;
    case GR_ABORT:   Serial.println(">>> ABORT (invalid sequence)"); break;
    case GR_TIMEOUT: Serial.println(">>> TIMEOUT"); break;
    default: break;
  }
  if (now - lastPrint > 250) {
    lastPrint = now;
    const char* names[] = {"IDLE", "A_FIRST", "B_FIRST", "BOTH", "CLEAR", "WAIT"};
    Serial.printf("A:%s  B:%s  state:%s\n", a ? "BLOCKED" : "clear", b ? "BLOCKED" : "clear", names[g.st]);
  }
}
