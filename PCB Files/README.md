# ARGUS Main Controller v1.3 (through-hole) - complete KiCad package

Open `argus_main_controller_v1_3.kicad_pro` in KiCad 8 or newer (KiCad 10 will offer to upgrade the files; say yes).

Everything the project needs is inside this folder:

| Path | What it is |
|---|---|
| `argus_main_controller_v1_3.kicad_pro / .kicad_sch / .kicad_pcb` | Project, single-sheet schematic (Glyph C3 in the centre, everything wired to it), routed PCB (67 x 58 mm, 2 layer, 1.6 mm) |
| `lib/ARGUS.kicad_sym` | All symbols used in the schematic (incl. the Glyph C3 halves and power symbols) |
| `lib/ARGUS.pretty/` | All 11 footprints used on the board |
| `fp-lib-table`, `sym-lib-table` | Project library tables pointing at `${KIPRJMOD}/lib` (nickname `ARGUS`) |
| `gerbers/` | Fabrication Gerbers + drill files (same as `argus_main_controller_v1_3_gerbers.zip`) |
| `argus_main_controller_v1_3_BOM.csv` | Bill of materials |
| `docs/argus_v1_3_wiring_diagram.pdf / .png` | Full wiring diagram: every Glyph pin to every module pin |
| `docs/argus_main_controller_v1_3_schematic.pdf` | Schematic PDF |
| `docs/argus_main_controller_v1_3_preview_top.png` | Board render |
| `argus_main_controller_v1_3_ERC.rpt / _DRC.rpt` | KiCad 8.0.8 checks run on this exact package |
| `argus_main_controller_v1_3_CHANGES.md` | What changed from v1.2 |

Check results (KiCad 8.0.8, this package): ERC 0 errors / 0 warnings. DRC 0 errors, 0 unconnected, 0 schematic-parity issues.
The 11 DRC warnings are `lib_footprint_mismatch`: silkscreen-only tweaks (moved labels) on the board copy of a few footprints. Copper and pads are identical to the library. Do NOT run "Update footprints from library", or the silk fixes are lost.

Footprints and symbols are copies of the KiCad 8 stock libraries, gathered into one `ARGUS` library, so the project opens on any PC without extra library setup.
The Glyph C3 is placed as two female sockets (J10 16-pin, J11 12-pin, rows 20.35 mm apart) matching the PCB Cupid GD001-Glyph-C3 footprint.
