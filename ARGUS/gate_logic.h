// Pure IR-gate state machine. No Arduino calls, so it can be tested alone.
// Feed it the two "blocked" flags and the time, every few ms.
#pragma once
#include <stdint.h>

enum GateState : uint8_t { G_IDLE, G_A_FIRST, G_B_FIRST, G_BOTH, G_CLEAR, G_WAIT };
enum GateResult : uint8_t { GR_NONE, GR_IN, GR_OUT, GR_ABORT, GR_TIMEOUT };

struct GateLogic {
  uint32_t debounceMs = 30, timeoutMs = 3000, lockoutMs = 300;
  GateState st = G_IDLE;
  bool aFirst = true;
  bool a = false, b = false;          // debounced
  bool rawA = false, rawB = false;
  uint32_t tA = 0, tB = 0, tStart = 0, tDone = 0;

  GateResult fail(GateResult r) { st = G_WAIT; return r; }

  GateResult update(bool inA, bool inB, uint32_t now) {
    if (inA != rawA) { rawA = inA; tA = now; }
    if (inB != rawB) { rawB = inB; tB = now; }
    if (now - tA >= debounceMs) a = rawA;
    if (now - tB >= debounceMs) b = rawB;

    bool active = st == G_A_FIRST || st == G_B_FIRST || st == G_BOTH || st == G_CLEAR;
    if (active && now - tStart > timeoutMs) return fail(GR_TIMEOUT);

    bool first  = aFirst ? a : b;
    bool second = aFirst ? b : a;

    switch (st) {
      case G_IDLE:
        if (a && b) return fail(GR_ABORT);           // both at once: direction unknown
        if (a || b) { aFirst = a; st = a ? G_A_FIRST : G_B_FIRST; tStart = now; }
        break;
      case G_A_FIRST:
      case G_B_FIRST:
        if (first && second) st = G_BOTH;
        else if (!first) return fail(GR_ABORT);      // left, or jumped sensors, before BOTH
        break;
      case G_BOTH:
        if (!first && second) st = G_CLEAR;
        else if (!second) return fail(GR_ABORT);     // backed out
        break;
      case G_CLEAR:
        if (first) return fail(GR_ABORT);            // reversed half way
        if (!second) {
          st = G_WAIT; tDone = now;
          return aFirst ? GR_IN : GR_OUT;
        }
        break;
      case G_WAIT:                                   // lockout + wait for both clear
        if (!a && !b && !rawA && !rawB && now - tDone >= lockoutMs) st = G_IDLE;
        break;
    }
    return GR_NONE;
  }
};
