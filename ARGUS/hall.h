#pragma once
#include <stdint.h>
void     hallBegin();
void     hallLoop();
void     hallEndSession();
bool     hallResetRoller();
bool     hallSimulate(float mm);
uint32_t hallSessionPulses();
