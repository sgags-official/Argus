// Seed registry, used only when /materials.json does not exist yet.
// UIDs are empty on purpose: assign your real tags with "Scan to register".
#pragma once
static const char SEED_MATERIALS[] = R"json([
 {"id":"ACR-3","uid":"","name":"Acrylic sheet 3mm","category":"Sheet","industry":"Fabrication","batch":"AC-2612-A",
  "thickness":3,"initialQty":10,"lengthM":0,"massG":0,"density":0,"mode":"STACK","threshold":3,"fillHeight":0},
 {"id":"PCB-07","uid":"","name":"PCB batch 07","category":"Electronics","industry":"PCB assembly","batch":"PCB-2612-07",
  "thickness":1.6,"initialQty":8,"lengthM":0,"massG":0,"density":0,"mode":"GATE","threshold":3,"fillHeight":0},
 {"id":"PLA-175","uid":"","name":"PLA filament 1.75","category":"Filament","industry":"3D printing","batch":"PLA-2611-B",
  "thickness":0,"initialQty":0,"lengthM":10,"massG":29.8,"density":2.98,"mode":"ROLLER","threshold":3,"fillHeight":0},
 {"id":"SCRAP-1","uid":"","name":"Scrap bin","category":"Waste","industry":"Fabrication","batch":"BIN-01",
  "thickness":0,"initialQty":0,"lengthM":0,"massG":0,"density":0,"mode":"FILL","threshold":80,"fillHeight":150}
])json";
