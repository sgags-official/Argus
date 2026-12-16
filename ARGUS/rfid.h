#pragma once
#include <Arduino.h>
void        rfidBegin();
void        rfidLoop();
bool        rfidOk();
void        rfidArmRegister();
bool        rfidRegisterArmed();
const char* rfidRegisteredUid();
