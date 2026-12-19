# ARGUS v1.3 through-hole (17 Dec 2026)
All parts through-hole and from the event shop list. Board 67 x 58 mm (10 mm taller than v1.2 to fit the 10 mm electrolytic C1 outside the Glyph's footprint). GPIO map, connector pinouts, Glyph footprint position (PCB Cupid library) and Lion Circuits template rules unchanged: tracks 0.3 mm (power 0.6), spacing 0.3 mm, vias 0.813/0.406 mm.
- ECHO divider: R1 10k + R2 2.2k over R3 10k + R4 10k -> 3.11 V at 5.0 V, 3.26 V at 5.25 V, 2.95 V at 4.75 V (VIH 2.48 V).
- Pull-ups R7/R8/R9 10k THT. Power LED 5 mm with R10 2.2k (~0.5 mA, dim but visible).
- C1 220 uF 50 V on 3V3. No capacitor on 5 V VBUS (100 uF would break the USB 10 uF limit; the HC-SR04 has its own).
- Buzzer driver (SI2302 + diode, no THT version in the shop) removed: J9 is now a 3-pin buzzer-module plug S/3V3/GND, S = GPIO1.
- Resistors sit under the Glyph lying flat (2.5 mm tall; Glyph sits ~11 mm up). Solder them before the sockets.
- Your 4 texts kept word-for-word; the 3 back-side lines moved lower (y 38.5-43.2) because the new resistor pads sit where they were.
Verification (KiCad 8.0.8): DRC 0 errors, 0 unconnected, 0 schematic-parity issues; ERC 0/0. Raster check of Gerbers: no silk within 0.15 mm of pads or 0.25 mm of holes. Warnings: 11 "footprint differs from library" from silkscreen trimming only.
Not verified: JLCDFM (run it yourself), physical fit.

## 17 Dec, schematic redraw (no board change)
- Schematic redrawn as one sheet with the Glyph C3 in the centre (J10 left row + J11 right row drawn as one block with real pin names) and every module wired to it. Power uses +5V / +3V3 / GND symbols.
- Removed the stale "BUZZER DRIVER / SI2302" note (v1.3 has no driver; J9 takes a buzzer module).
- PCB: net names /+3V3, /GND, /+5V renamed to +3V3, GND, +5V to match the power symbols. Copper, mask, silk and outline Gerbers regenerated and compared: geometry identical to the submitted Gerbers.
