// The gate is sampled from a 2 ms esp_timer, so a slow RFID poll or OLED refresh
// cannot make it miss an edge. Results are handed to loop() through a queue.
#include "gate.h"
#include <Arduino.h>
#include <esp_timer.h>
#include "config.h"
#include "gate_logic.h"
#include "inventory.h"
#include "display.h"

static GateLogic     logic;
static QueueHandle_t q;
static const char*   fault = "";

static void sample(void*) {
  GateResult r = logic.update(digitalRead(PIN_IR_A) == LOW, digitalRead(PIN_IR_B) == LOW, millis());
  if (r != GR_NONE) xQueueSend(q, &r, 0);
}

void gateBegin() {
  pinMode(PIN_IR_A, INPUT_PULLUP);
  pinMode(PIN_IR_B, INPUT_PULLUP);
  logic.debounceMs = GATE_DEBOUNCE_MS;
  logic.timeoutMs  = GATE_TIMEOUT_MS;
  logic.lockoutMs  = GATE_LOCKOUT_MS;
  q = xQueueCreate(8, sizeof(GateResult));
  static esp_timer_handle_t t;
  esp_timer_create_args_t args = {};
  args.callback = sample;
  args.name = "gate";
  esp_timer_create(&args, &t);
  esp_timer_start_periodic(t, 2000);
}

void gateLoop() {
  GateResult r;
  while (xQueueReceive(q, &r, 0) == pdTRUE) {
    Lock l;
    switch (r) {
      case GR_IN:      fault = ""; applyGate(scannedMaterial(), true,  "GATE"); break;
      case GR_OUT:     fault = ""; applyGate(scannedMaterial(), false, "GATE"); break;
      case GR_ABORT:   fault = "invalid sequence"; displayToast("GATE ABORT", "bad sequence"); break;
      case GR_TIMEOUT: fault = "timeout";          displayToast("GATE ABORT", "timeout"); break;
      default: break;
    }
  }
}

const char* gateStateName() {
  static const char* n[] = {"IDLE", "A_FIRST", "B_FIRST", "BOTH", "CLEAR", "WAIT"};
  return n[logic.st];
}
const char* gateLastFault() { return fault; }
