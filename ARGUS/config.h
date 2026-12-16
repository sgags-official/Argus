// ARGUS - pins and tunables. Pins are fixed by the hardware.
#pragma once

#define PIN_HALL     0
#define PIN_BUZZER   1
#define PIN_TRIG     2
#define PIN_ECHO     21
#define PIN_IR_A     3
#define PIN_IR_B     20
#define PIN_SDA      4
#define PIN_SCL      5
#define PIN_MOSI     6
#define PIN_MISO     7
#define PIN_CS       8
#define PIN_BUTTON   9
#define PIN_SCK      10

// Optional: put your hotspot here, or set it later from the website.
#define DEFAULT_WIFI_SSID  ""
#define DEFAULT_WIFI_PASS  ""
#define AP_SSID            "ARGUS-Setup"
#define MDNS_NAME          "argus"
#define WIFI_TIMEOUT_MS    15000

#define SCAN_VALID_MS      20000
#define REGISTER_ARM_MS    15000

#define GATE_DEBOUNCE_MS   30
#define GATE_TIMEOUT_MS    3000
#define GATE_LOCKOUT_MS    300

#define US_SAMPLES         9
#define US_PING_GAP_MS     70
#define US_MIN_MM          20
#define US_MAX_MM          2000

#define HALL_GLITCH_US     20000
#define ROLLER_IDLE_MS     2500

#define DEFAULT_CIRC_MM    100.0f
#define DEFAULT_MAGNETS    1
#define DEFAULT_RATE_N     8
