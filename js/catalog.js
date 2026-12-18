/*
  ARGUS catalog: standard stackable sizes + seed inventory for the five
  industries in Problem Statement 02 (PCB, CNC/VMC, laser, 3D printing, spinning).
*/
'use strict';

/* Stackable material families and their standard thicknesses (mm).
   An RFID tag on the tray points at one family + thickness. */
window.STACK_FAMILIES = [
  { id: 'ACR', name: 'Acrylic (PMMA) sheet', industry: 'Laser cutting', cost: 18, sizes: [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25] },
  { id: 'PC', name: 'Polycarbonate sheet', industry: 'Laser cutting', cost: 24, sizes: [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12] },
  { id: 'MDF', name: 'MDF board', industry: 'Laser cutting', cost: 6, sizes: [2.5, 3, 4, 6, 9, 12, 16, 18, 25] },
  { id: 'PLY', name: 'Plywood (birch)', industry: 'Laser cutting', cost: 9, sizes: [1.5, 3, 4, 6, 9, 12, 15, 18] },
  { id: 'MS', name: 'Mild steel sheet (CRCA)', industry: 'Laser cutting', cost: 32, sizes: [0.5, 0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12] },
  { id: 'SS', name: 'Stainless steel 304 sheet', industry: 'Laser cutting', cost: 95, sizes: [0.5, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6] },
  { id: 'AL', name: 'Aluminium 6061 plate', industry: 'CNC and VMC', cost: 60, sizes: [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25] },
  { id: 'ALB', name: 'Aluminium 6061 billet (flat bar)', industry: 'CNC and VMC', cost: 140, sizes: [10, 12, 16, 20, 25, 30, 40, 50] },
  { id: 'EN8', name: 'EN8 steel billet (square)', industry: 'CNC and VMC', cost: 210, sizes: [16, 20, 25, 32, 40, 50] },
  { id: 'BR', name: 'Brass plate', industry: 'CNC and VMC', cost: 120, sizes: [1, 2, 3, 5, 6, 8, 10, 12] },
  { id: 'POM', name: 'Delrin (POM) sheet', industry: 'CNC and VMC', cost: 45, sizes: [3, 5, 6, 8, 10, 12, 15, 20, 25] },
  { id: 'FR4', name: 'FR-4 copper-clad laminate', industry: 'PCB manufacturing', cost: 85, sizes: [0.4, 0.6, 0.8, 1, 1.2, 1.6, 2, 2.4, 3.2] },
];

window.stackItemId = (fam, t) => `${fam}-${String(t).replace('.', 'p')}`;
window.makeStackItem = (famId, t, extra = {}) => {
  const f = window.STACK_FAMILIES.find((x) => x.id === famId);
  return {
    id: window.stackItemId(famId, t),
    name: `${f.name} ${t} mm`,
    family: famId,
    industry: f.industry,
    category: 'Raw material',
    method: 'stack',
    unit: 'pcs',
    thicknessMm: t,
    stock: 0, min: 4, max: 30, dailyUse: 2, leadDays: 3,
    unitCost: Math.round(f.cost * Math.max(1, t) * 1.2),
    location: 'Smart tray',
    ...extra,
  };
};

/* Seed inventory. Methods: conveyor (IR gate count), stack (ultrasonic tray +
   RFID), roller (Hall filament wheel), manual (updated by admin / ERP). */
window.seedInventory = function seedInventory() {
  const items = [
    // ---------- PCB manufacturing ----------
    window.makeStackItem('FR4', 1.6, { stock: 24, min: 10, max: 60, dailyUse: 2, leadDays: 4, location: 'Rack P-1' }),
    window.makeStackItem('FR4', 0.8, { stock: 14, min: 6, max: 40, dailyUse: 2, leadDays: 4, location: 'Rack P-1' }),
    { id: 'PCB-CMP-0805', name: '0805 10k resistors (reel)', industry: 'PCB manufacturing', category: 'Components', method: 'manual', unit: 'pcs', stock: 9200, min: 4000, max: 20000, dailyUse: 350, leadDays: 5, unitCost: 0.3, location: 'ESD cabinet E-2' },
    { id: 'PCB-CMP-C3', name: 'ESP32-C3 modules', industry: 'PCB manufacturing', category: 'Components', method: 'manual', unit: 'pcs', stock: 85, min: 30, max: 200, dailyUse: 4, leadDays: 7, unitCost: 260, location: 'ESD cabinet E-1' },
    { id: 'PCB-DRL-08', name: 'Carbide drill bit 0.8 mm', industry: 'PCB manufacturing', category: 'Consumables', method: 'manual', unit: 'pcs', stock: 36, min: 15, max: 80, dailyUse: 4, leadDays: 6, unitCost: 75, location: 'Tool crib T-3' },
    { id: 'PCB-FIN-ARG', name: 'Finished PCB: ARGUS controller', industry: 'PCB manufacturing', category: 'Finished goods', method: 'conveyor', unit: 'pcs', stock: 120, min: 40, max: 400, dailyUse: 20, leadDays: 1, unitCost: 450, location: 'FG store F-1' },
    // ---------- CNC and VMC ----------
    window.makeStackItem('AL', 10, { stock: 9, min: 5, max: 20, dailyUse: 2, leadDays: 5, location: 'Rack C-1' }),
    window.makeStackItem('ALB', 25, { stock: 12, min: 6, max: 30, dailyUse: 3, leadDays: 5, location: 'Billet rack B-2' }),
    window.makeStackItem('EN8', 40, { stock: 3, min: 2, max: 6, dailyUse: 0.5, leadDays: 7, location: 'Smart tray' }),
    { id: 'CNC-EM-6', name: 'Carbide end mill 6 mm', industry: 'CNC and VMC', category: 'Cutting tools', method: 'manual', unit: 'pcs', stock: 14, min: 6, max: 30, dailyUse: 1.5, leadDays: 6, unitCost: 1450, location: 'Tool crib T-1' },
    { id: 'CNC-MP-112', name: 'Machined flange MF-112', industry: 'CNC and VMC', category: 'Machined parts', method: 'manual', unit: 'pcs', stock: 64, min: 20, max: 150, dailyUse: 6, leadDays: 2, unitCost: 680, location: 'WIP W-4' },
    { id: 'CNC-SCRAP', name: 'Aluminium chips (scrap)', industry: 'CNC and VMC', category: 'Scrap', method: 'manual', unit: 'kg', stock: 38, min: 0, max: 120, dailyUse: 0, leadDays: 0, unitCost: 110, location: 'Scrap bin S-1', scrap: true },
    // ---------- Laser cutting ----------
    window.makeStackItem('ACR', 2, { stock: 10, min: 6, max: 40, dailyUse: 1, leadDays: 3, location: 'Rack L-2' }),
    window.makeStackItem('ACR', 3, { stock: 22, min: 8, max: 50, dailyUse: 1.5, leadDays: 3, location: 'Smart tray' }),
    window.makeStackItem('ACR', 5, { stock: 11, min: 5, max: 30, dailyUse: 2, leadDays: 3, location: 'Rack L-2' }),
    window.makeStackItem('MS', 1.5, { stock: 30, min: 12, max: 80, dailyUse: 2.5, leadDays: 4, location: 'Rack L-4' }),
    window.makeStackItem('SS', 1, { stock: 17, min: 8, max: 40, dailyUse: 1, leadDays: 6, location: 'Rack L-5' }),
    { id: 'LSR-REM-ACR', name: 'Reusable acrylic remnants', industry: 'Laser cutting', category: 'Remnants', method: 'manual', unit: 'pcs', stock: 17, min: 0, max: 60, dailyUse: 0, leadDays: 0, unitCost: 25, location: 'Remnant rack R-1' },
    { id: 'LSR-CUT-ENC', name: 'Cut parts: enclosure panels', industry: 'Laser cutting', category: 'Cut parts', method: 'manual', unit: 'pcs', stock: 140, min: 50, max: 300, dailyUse: 12, leadDays: 1, unitCost: 55, location: 'WIP W-2' },
    // ---------- 3D printing ----------
    { id: 'FIL-PLA-BLK', name: 'PLA 1.75 mm black (1 kg spool)', industry: '3D printing', category: 'Filament', method: 'roller', unit: 'g', stock: 1000, min: 150, max: 1000, dailyUse: 90, leadDays: 2, unitCost: 1.1, location: 'Printer bay 1', gPerM: 2.98, mmPerPulse: 40, spoolG: 1000, usedMm: 0 },
    { id: 'FIL-PETG-WHT', name: 'PETG 1.75 mm white (1 kg spool)', industry: '3D printing', category: 'Filament', method: 'roller', unit: 'g', stock: 740, min: 150, max: 1000, dailyUse: 60, leadDays: 2, unitCost: 1.3, location: 'Dry box D-1', gPerM: 3.02, mmPerPulse: 40, spoolG: 1000, usedMm: 0 },
    { id: 'FIL-TPU-RED', name: 'TPU 95A 1.75 mm red (0.5 kg)', industry: '3D printing', category: 'Filament', method: 'roller', unit: 'g', stock: 260, min: 100, max: 500, dailyUse: 20, leadDays: 4, unitCost: 2.4, location: 'Dry box D-2', gPerM: 2.89, mmPerPulse: 40, spoolG: 500, usedMm: 0 },
    { id: 'PRN-COMP', name: 'Printed components', industry: '3D printing', category: 'Finished goods', method: 'manual', unit: 'pcs', stock: 56, min: 20, max: 200, dailyUse: 5, leadDays: 1, unitCost: 90, location: 'FG store F-2' },
    { id: 'PRN-FAIL', name: 'Failed prints', industry: '3D printing', category: 'Scrap', method: 'manual', unit: 'kg', stock: 0.6, min: 0, max: 5, dailyUse: 0, leadDays: 0, unitCost: 0, location: 'Scrap bin S-3', scrap: true },
    // ---------- Spinning mills ----------
    { id: 'SPN-COT', name: 'Raw cotton (bale)', industry: 'Spinning mills', category: 'Raw material', method: 'manual', unit: 'kg', stock: 850, min: 300, max: 2000, dailyUse: 60, leadDays: 5, unitCost: 165, location: 'Bale yard Y-1' },
    { id: 'SPN-SLV', name: 'Sliver cans', industry: 'Spinning mills', category: 'WIP', method: 'manual', unit: 'cans', stock: 24, min: 10, max: 60, dailyUse: 2.5, leadDays: 1, unitCost: 900, location: 'Drawing D-3' },
    { id: 'SPN-BOB', name: 'Yarn bobbins 30s count', industry: 'Spinning mills', category: 'WIP', method: 'manual', unit: 'pcs', stock: 180, min: 80, max: 500, dailyUse: 22, leadDays: 1, unitCost: 140, location: 'Ring frame R-2' },
    { id: 'SPN-CONE', name: 'Finished yarn cones', industry: 'Spinning mills', category: 'Finished goods', method: 'manual', unit: 'pcs', stock: 420, min: 150, max: 1000, dailyUse: 35, leadDays: 1, unitCost: 320, location: 'FG store F-3' },
    { id: 'SPN-WST', name: 'Fibre waste', industry: 'Spinning mills', category: 'Scrap', method: 'manual', unit: 'kg', stock: 46, min: 0, max: 200, dailyUse: 0, leadDays: 0, unitCost: 40, location: 'Waste room W-9', scrap: true },
  ];
  const map = {};
  for (const it of items) map[it.id] = { updated: Date.now(), ...it };
  return map;
};

window.INDUSTRIES = ['PCB manufacturing', 'CNC and VMC', 'Laser cutting', '3D printing', 'Spinning mills'];
