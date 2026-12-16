// TEST 4: HC-SR04, median of 9, non-blocking.
// PASS: a flat board at 100 mm reads about 100 mm. Leave it still for 30 s and watch how much
//       the median wanders: that number decides the thinnest sheet you can honestly count.
volatile uint32_t riseUs = 0, widthUs = 0;
volatile bool done = false;
void IRAM_ATTR onEcho() {
  uint32_t t = micros();
  if (digitalRead(21)) riseUs = t;
  else if (riseUs) { widthUs = t - riseUs; riseUs = 0; done = true; }
}
float buf[9], lo = 1e9, hi = 0;
int nValid = 0, nPings = 0;
uint32_t pingAt = 0;

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  pinMode(21, INPUT);
  attachInterrupt(digitalPinToInterrupt(21), onEcho, CHANGE);
}

void loop() {
  uint32_t now = millis();
  if (now - pingAt < 70) return;
  if (pingAt) {
    if (done) {
      float mm = widthUs * 0.1715f;
      if (mm >= 20 && mm <= 2000) buf[nValid++] = mm;
    }
    nPings++;
  }
  if (nPings == 9) {
    if (nValid >= 5) {
      for (int i = 1; i < nValid; i++) {
        float v = buf[i]; int j = i - 1;
        while (j >= 0 && buf[j] > v) { buf[j + 1] = buf[j]; j--; }
        buf[j + 1] = v;
      }
      float med = buf[nValid / 2];
      lo = min(lo, med); hi = max(hi, med);
      Serial.printf("median %6.1f mm   (%d/9 valid)   wander so far: %.1f mm\n", med, nValid, hi - lo);
    } else {
      Serial.printf("only %d/9 valid - check TRIG 2, ECHO 21, 5V, common GND\n", nValid);
    }
    nValid = nPings = 0;
  }
  done = false; riseUs = 0;
  digitalWrite(2, HIGH); delayMicroseconds(10); digitalWrite(2, LOW);
  pingAt = now;
}
