// TEST 2: RC522.
// PASS: version is 0x91 or 0x92 (clones: 0x88, 0x12, 0xB2...), and tapping a tag prints its UID.
// 0x00 or 0xFF = wiring problem.
#include <SPI.h>
#include <MFRC522.h>
MFRC522 rfid(8, MFRC522::UNUSED_PIN);   // CS 8, RST tied to 3V3
uint32_t lastPoll = 0, lastInfo = 0;

void setup() {
  Serial.begin(115200);
  SPI.begin(10, 7, 6, 8);               // SCK, MISO, MOSI, CS
  rfid.PCD_Init();
}

void loop() {
  uint32_t now = millis();
  if (now - lastInfo > 3000) {
    lastInfo = now;
    Serial.printf("RC522 version: 0x%02X\n", rfid.PCD_ReadRegister(MFRC522::VersionReg));
  }
  if (now - lastPoll < 120) return;
  lastPoll = now;
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;
  Serial.print("UID: ");
  for (byte i = 0; i < rfid.uid.size; i++) Serial.printf("%02X", rfid.uid.uidByte[i]);
  Serial.println();
  rfid.PICC_HaltA();
}
