#include "web.h"
#include <WiFi.h>
#include <ESPmDNS.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <AsyncJson.h>
#include <time.h>
#include "config.h"
#include "inventory.h"
#include "rfid.h"
#include "hall.h"
#include "ultrasonic.h"
#include "web_page.h"

static AsyncWebServer server(80);
static AsyncWebSocket ws("/ws");

enum NetState { NET_CONNECTING, NET_STA, NET_AP };
static NetState net = NET_AP;
static uint32_t netAt = 0, rebootAt = 0;

bool webIsAp() { return net == NET_AP; }
String webIp() {
  if (net == NET_AP)  return WiFi.softAPIP().toString();
  if (net == NET_STA) return WiFi.localIP().toString();
  return "connecting...";
}

static void startMdns() {
  MDNS.end();
  if (MDNS.begin(MDNS_NAME)) MDNS.addService("http", "tcp", 80);
}

static void startAp() {
  WiFi.disconnect(true);
  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_SSID);
  net = NET_AP;
  startMdns();
  Serial.printf("[wifi] AP \"%s\"  http://%s\n", AP_SSID, webIp().c_str());
}

static void sendDoc(AsyncWebServerRequest* req, JsonDocument& d, int code = 200) {
  String out;
  serializeJson(d, out);
  req->send(code, "application/json", out);
}

static void reply(AsyncWebServerRequest* req, bool ok, const String& error = "") {
  JsonDocument d;
  d["ok"] = ok;
  if (!ok) d["error"] = error;
  sendDoc(req, d, ok ? 200 : 409);
}

static String arg(AsyncWebServerRequest* req, const char* name) {
  return req->hasParam(name) ? req->getParam(name)->value() : String();
}

static void routes() {
  server.on("/", HTTP_GET, [](AsyncWebServerRequest* req) {
    req->send(200, "text/html", (const uint8_t*)INDEX_HTML, strlen(INDEX_HTML));
  });

  server.on("/api/state", HTTP_GET, [](AsyncWebServerRequest* req) {
    JsonDocument d;
    { Lock l; stateToJson(d); }
    sendDoc(req, d);
  });

  server.on("/api/events", HTTP_GET, [](AsyncWebServerRequest* req) {
    JsonDocument d;
    { Lock l; eventsToJson(d.to<JsonArray>()); }
    sendDoc(req, d);
  });

  server.on("/api/materials", HTTP_GET, [](AsyncWebServerRequest* req) {
    JsonDocument d;
    { Lock l; materialsToJson(d.to<JsonArray>()); }
    sendDoc(req, d);
  });

  auto* save = new AsyncCallbackJsonWebHandler("/api/materials",
    [](AsyncWebServerRequest* req, JsonVariant& json) {
      String err;
      bool ok;
      { Lock l; ok = upsertMaterial(json.as<JsonObjectConst>(), err); }
      reply(req, ok, err);
    });
  save->setMethod(HTTP_POST);
  server.addHandler(save);

  server.on("/api/materials", HTTP_DELETE, [](AsyncWebServerRequest* req) {
    bool ok;
    { Lock l; ok = deleteMaterial(arg(req, "id").c_str()); }
    reply(req, ok, "No such material");
  });

  server.on("/api/register", HTTP_POST, [](AsyncWebServerRequest* req) {
    { Lock l; rfidArmRegister(); }
    reply(req, true);
  });

  server.on("/api/tare", HTTP_POST, [](AsyncWebServerRequest* req) {
    bool ok;
    { Lock l; ok = ultrasonicTare(); }
    reply(req, ok, "No valid distance reading, or no STACK/FILL material on the tray");
  });

  server.on("/api/roller/reset", HTTP_POST, [](AsyncWebServerRequest* req) {
    bool ok;
    { Lock l; ok = hallResetRoller(); }
    reply(req, ok, "No ROLLER material selected");
  });

  server.on("/api/ack", HTTP_POST, [](AsyncWebServerRequest* req) {
    { Lock l; ackAlerts(arg(req, "id").c_str()); }
    reply(req, true);
  });

  server.on("/api/simulate", HTTP_POST, [](AsyncWebServerRequest* req) {
    String type = arg(req, "type"), id = arg(req, "id");
    bool ok = false;
    {
      Lock l;
      if (type == "IN" || type == "OUT") ok = applyGate(findById(id.c_str()), type == "IN", "SIM");
      else if (type == "USE") ok = hallSimulate(500);
    }
    reply(req, ok, "Pick a STACK/GATE material for IN/OUT (USE needs a ROLLER material)");
  });

  auto* settings = new AsyncCallbackJsonWebHandler("/api/config",
    [](AsyncWebServerRequest* req, JsonVariant& json) {
      JsonObjectConst o = json.as<JsonObjectConst>();
      {
        Lock l;
        float c = o["circMm"] | cfg.circMm;
        int   m = o["magnets"] | cfg.magnets;
        int   n = o["rateN"] | cfg.rateN;
        if (c <= 0 || m < 1 || n < 2 || n > MAX_RATE) { reply(req, false, "Check the values"); return; }
        cfg.circMm = c; cfg.magnets = m; cfg.rateN = n;
        if (o["ssid"].is<const char*>()) {
          strlcpy(cfg.ssid, o["ssid"] | "", sizeof(cfg.ssid));
          strlcpy(cfg.pass, o["pass"] | "", sizeof(cfg.pass));
          rebootAt = millis() + 2500;
        }
        saveConfig();
      }
      reply(req, true);
    });
  settings->setMethod(HTTP_POST);
  server.addHandler(settings);

  ws.onEvent([](AsyncWebSocket*, AsyncWebSocketClient*, AwsEventType, void*, uint8_t*, size_t) {});
  server.addHandler(&ws);
  server.onNotFound([](AsyncWebServerRequest* req) { req->redirect("/"); });
}

void webBegin() {
  WiFi.persistent(false);
  if (cfg.ssid[0]) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(cfg.ssid, cfg.pass);
    net = NET_CONNECTING; netAt = millis();
    Serial.printf("[wifi] connecting to %s\n", cfg.ssid);
  } else {
    startAp();
  }
  routes();
  server.begin();
}

void webLoop() {
  uint32_t now = millis();
  if (net == NET_CONNECTING) {
    if (WiFi.status() == WL_CONNECTED) {
      net = NET_STA;
      startMdns();
      configTzTime("IST-5:30", "pool.ntp.org", "time.google.com");
      Serial.printf("[wifi] connected  http://%s  http://%s.local\n", webIp().c_str(), MDNS_NAME);
    } else if (now - netAt > WIFI_TIMEOUT_MS) {
      startAp();
    }
  }
  if (rebootAt && (int32_t)(now - rebootAt) >= 0) ESP.restart();

  static uint32_t last = 0;
  if (now - last >= 500) {
    last = now;
    ws.cleanupClients();
    if (ws.count() && ws.availableForWriteAll()) {
      JsonDocument d;
      { Lock l; stateToJson(d); }
      String out;
      serializeJson(d, out);
      ws.textAll(out);
    }
  }
}
