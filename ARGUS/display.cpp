#include "display.h"
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "config.h"
#include "inventory.h"
#include "ultrasonic.h"
#include "hall.h"
#include "web.h"

static Adafruit_SSD1306 oled(128, 64, &Wire, -1);
static bool     ok = false;
static int      page = 0;
static const int PAGES = 5;
static char     toastA[32] = "", toastB[32] = "";
static uint32_t toastAt = 0;
static bool     toastOn = false;

static int      beepLeft = 0, beepOn = 0, beepOff = 0;
static bool     buzzing = false;
static uint32_t beepAt = 0;

void beep(int times, int onMs, int offMs) {
  beepLeft = times; beepOn = onMs; beepOff = offMs;
  buzzing = true; beepAt = millis();
  digitalWrite(PIN_BUZZER, HIGH);
}

void beepStop() { beepLeft = 0; buzzing = false; digitalWrite(PIN_BUZZER, LOW); }

static void beepLoop() {
  if (beepLeft <= 0) return;
  uint32_t dt = millis() - beepAt;
  if (buzzing && dt >= (uint32_t)beepOn) {
    digitalWrite(PIN_BUZZER, LOW);
    buzzing = false; beepAt = millis(); beepLeft--;
  } else if (!buzzing && dt >= (uint32_t)beepOff) {
    digitalWrite(PIN_BUZZER, HIGH);
    buzzing = true; beepAt = millis();
  }
}

void displayToast(const char* title, const char* line) {
  strlcpy(toastA, title, sizeof(toastA));
  strlcpy(toastB, line, sizeof(toastB));
  toastAt = millis(); toastOn = true;
}

void displayBegin() {
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);
  pinMode(PIN_BUTTON, INPUT_PULLUP);
  Wire.begin(PIN_SDA, PIN_SCL);
  Wire.setClock(400000);
  ok = oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  if (!ok) { Serial.println("[oled] not found at 0x3C"); return; }
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextWrap(false);
}

static void buttonLoop() {
  static bool armed = false, raw = true, stable = true;
  static uint32_t t = 0;
  uint32_t now = millis();
  bool r = digitalRead(PIN_BUTTON);
  if (now < 2000) return;                 // GPIO9 is BOOT: ignore it during startup
  if (!armed) { armed = r; return; }      // and until it has been seen released
  if (r != raw) { raw = r; t = now; }
  if (now - t >= 30 && raw != stable) {
    stable = raw;
    if (!stable) { page = (page + 1) % PAGES; toastOn = false; }
  }
}

static void header(const char* title) {
  oled.fillRect(0, 0, 128, 11, SSD1306_WHITE);
  oled.setTextColor(SSD1306_BLACK);
  oled.setCursor(2, 2);
  oled.print(title);
  oled.setCursor(104, 2);
  oled.printf("%d/%d", page + 1, PAGES);
  oled.setTextColor(SSD1306_WHITE);
}

static void line(int row, const char* fmt, ...) {
  char b[40];
  va_list ap; va_start(ap, fmt);
  vsnprintf(b, sizeof(b), fmt, ap);
  va_end(ap);
  oled.setCursor(0, 15 + row * 10);
  oled.print(b);
}

static void draw() {
  Lock l;
  oled.clearDisplay();
  if (toastOn) {
    oled.drawRect(0, 0, 128, 64, SSD1306_WHITE);
    oled.setCursor(6, 16); oled.print(toastA);
    oled.setCursor(6, 36); oled.print(toastB);
    return;
  }
  switch (page) {
    case 0: {
      header("MATERIAL");
      Material* m = scannedMaterial();
      if (m) {
        line(0, "%s", m->name);
        line(1, "%s  %s", m->id, MODE_NAMES[m->mode]);
        line(2, "Stock: %.1f", currentStock(m));
        line(3, "Scan valid %lus", (unsigned long)((SCAN_VALID_MS - (millis() - scanAt)) / 1000));
      } else {
        line(0, "Scan an RFID tag");
        if (lastUid[0] && !lastUidKnown) { line(1, "UNREGISTERED"); line(2, "%s", lastUid); }
      }
      line(4, "%s", webIp().c_str());
      break;
    }
    case 1: {
      header("LAST EVENT");
      if (!evCount) { line(0, "No events yet"); break; }
      const Event& e = events[evCount - 1];
      line(0, "#%lu %s", (unsigned long)e.seq, e.type);
      line(1, "%s", e.mat);
      line(2, "%.2f %s", e.qty, e.unit);
      line(3, "via %s", e.source);
      line(4, "boot %lu  +%lus", (unsigned long)e.boot, (unsigned long)e.up);
      break;
    }
    case 2: {
      header("STACK / FILL");
      const UsResult& r = ultrasonicResult();
      Material* m = findById(trayId);
      line(0, "%s", m ? m->name : "no tray material");
      if (!r.valid)      { line(1, "No echo"); break; }
      line(1, "Dist  %.0f mm", r.distMm);
      if (!r.tared)      { line(2, "Not tared"); break; }
      line(2, "Height %.1f mm", r.heightMm);
      if (m && m->mode == M_FILL) line(3, "Fill  %.0f %%", r.pct);
      else                        line(3, "Count %d", r.count);
      line(4, "%s", r.ok ? "OK" : "UNCERTAIN");
      break;
    }
    case 3: {
      header("ROLLER");
      Material* m = findById(rollerId);
      if (!m) { line(0, "no roller material"); break; }
      line(0, "%s", m->name);
      line(1, "Used  %.2f m", m->consumedMm / 1000);
      line(2, "Left  %.2f m", currentStock(m));
      line(3, "Used ~%.1f g (est)", m->consumedMm / 1000 * m->density);
      line(4, "Left ~%.0f g (est)", max(0.0f, m->massG - m->consumedMm / 1000 * m->density));
      break;
    }
    case 4: {
      header("ALERTS");
      int row = 0;
      for (int i = 0; i < matCount && row < 5; i++) {
        Material& m = mats[i];
        if (m.low  && row < 5) line(row++, "%s %s%s", m.mode == M_FILL ? "FULL" : "LOW", m.id, m.lowAck ? " ack" : "");
        if (m.disc && row < 5) line(row++, "DIFF %s%s", m.id, m.discAck ? " ack" : "");
      }
      if (!row) line(0, "All clear");
      break;
    }
  }
}

void displayLoop() {
  beepLoop();
  buttonLoop();
  if (toastOn && millis() - toastAt > 2200) toastOn = false;
  static uint32_t last = 0;
  if (!ok || millis() - last < 250) return;
  last = millis();
  draw();
  oled.display();
}
