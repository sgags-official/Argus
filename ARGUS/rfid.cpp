#include "rfid.h"
#include <SPI.h>
#include <MFRC522.h>
#include "config.h"
#include "inventory.h"
#include "display.h"

static MFRC522  mfrc(PIN_CS, MFRC522::UNUSED_PIN);   // RST is tied to 3V3
static bool     ok = false;
static bool     armed = false;
static uint32_t armedAt = 0;
static char     regUid[24] = "";

void rfidBegin() {
  SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI, PIN_CS);
  mfrc.PCD_Init();
  byte v = mfrc.PCD_ReadRegister(MFRC522::VersionReg);
  ok = v != 0x00 && v != 0xFF;
  Serial.printf("[rfid] version 0x%02X %s\n", v, ok ? "OK" : "NOT FOUND");
}

bool        rfidOk()            { return ok; }
bool        rfidRegisterArmed() { return armed; }
const char* rfidRegisteredUid() { return regUid; }
void rfidArmRegister() { armed = true; armedAt = millis(); regUid[0] = 0; }

void rfidLoop() {
  static uint32_t last = 0;
  uint32_t now = millis();
  if (armed && now - armedAt > REGISTER_ARM_MS) armed = false;
  if (!ok || now - last < 120) return;
  last = now;
  if (!mfrc.PICC_IsNewCardPresent() || !mfrc.PICC_ReadCardSerial()) return;

  char uid[24] = "";
  for (byte i = 0; i < mfrc.uid.size && i < 10; i++)
    sprintf(uid + 2 * i, "%02X", mfrc.uid.uidByte[i]);
  mfrc.PICC_HaltA();
  mfrc.PCD_StopCrypto1();

  Lock l;
  if (armed) {
    armed = false;
    strlcpy(regUid, uid, sizeof(regUid));
    displayToast("TAG CAPTURED", uid);
    beep(2, 60, 60);
  } else {
    onTag(uid);
  }
}
