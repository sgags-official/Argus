// TEST 5: DRV5032 roller counter.
// PASS: turn the roller 10 times SLOWLY (about 1 rev/s): pulses = 10 x magnets.
//       Then speed up to find where it starts missing pulses.
const float CIRC_MM = 100.0;   // set to your roller
const int   MAGNETS = 1;
volatile uint32_t pulses = 0, lastUs = 0;
void IRAM_ATTR onFall() {
  uint32_t t = micros();
  if (t - lastUs >= 20000) { pulses++; lastUs = t; }
}
uint32_t lastPrint = 0;

void setup() {
  Serial.begin(115200);
  pinMode(0, INPUT);
  attachInterrupt(digitalPinToInterrupt(0), onFall, FALLING);
}

void loop() {
  if (millis() - lastPrint < 300) return;
  lastPrint = millis();
  Serial.printf("pin:%s  pulses:%lu  length:%.0f mm\n",
                digitalRead(0) ? "HIGH" : "LOW (magnet)", (unsigned long)pulses, pulses * CIRC_MM / MAGNETS);
}
