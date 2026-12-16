// TEST 1: OLED + front button + buzzer.
// PASS: serial lists 0x3C, OLED shows a press counter, each press gives a short beep.
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
bool ok, raw = true, stable = true;
int presses = 0;
uint32_t changedAt = 0, beepAt = 0, lastDraw = 0;

void setup() {
  Serial.begin(115200);
  pinMode(9, INPUT_PULLUP);
  pinMode(1, OUTPUT);
  digitalWrite(1, LOW);
  Wire.begin(4, 5);
  for (byte a = 8; a < 120; a++) {
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) Serial.printf("I2C device at 0x%02X\n", a);
  }
  ok = oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.setTextColor(SSD1306_WHITE);
}

void loop() {
  uint32_t now = millis();
  bool r = digitalRead(9);
  if (r != raw) { raw = r; changedAt = now; }
  if (now > 2000 && now - changedAt > 30 && raw != stable) {
    stable = raw;
    if (!stable) { presses++; beepAt = now; digitalWrite(1, HIGH); Serial.printf("press %d\n", presses); }
  }
  if (beepAt && now - beepAt > 100) { digitalWrite(1, LOW); beepAt = 0; }
  if (now - lastDraw > 500) {
    lastDraw = now;
    if (!ok) { Serial.println("OLED NOT FOUND at 0x3C"); return; }
    oled.clearDisplay();
    oled.setTextSize(2); oled.setCursor(0, 0);  oled.print("ARGUS");
    oled.setTextSize(1); oled.setCursor(0, 28); oled.printf("presses: %d", presses);
    oled.setCursor(0, 44); oled.printf("uptime: %lus", (unsigned long)(now / 1000));
    oled.display();
  }
}
