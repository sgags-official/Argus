# ARGUS camera counter (camera.html)

Uses any phone as a counting camera. Open `https://<your-vercel-site>/camera.html` on the phone
(must be https, the camera does not work on plain http). On a laptop the same page opens on **Live view**.
Force a tab with `?view=cam` or `?view=live`.

## Modes
- **AI objects**: COCO-SSD (TensorFlow.js 4.22, ssdlite_mobilenet_v2, runs on the phone, ~18 MB first load,
  then cached) counts 80 everyday kinds: bottle, cup, cell phone, scissors, book, laptop, mouse, keyboard...
  "Count only" limits it to one kind. It cannot recognise custom parts like washers or PCBs.
- **Parts on a sheet**: works for any part. Lay parts apart on plain paper that contrasts with them, hold the
  phone straight above. Otsu threshold -> 3x3 open -> connected shapes -> count. Specks below the size
  slider and shapes touching the frame edge are ignored. "Split touching parts" counts a shape ~2x the
  typical size as 2. Pick the inventory item (list comes from the dashboard's retained state) or type a name.

The number shown is the most common count over the last 9 frames, so it does not flicker.
**Send** pushes one count; **Live send** pushes every 3 s while the count changes (heartbeat 15 s).

## MQTT (same broker and prefix as the dashboard)
| Topic | Retained | Payload |
|---|---|---|
| `<P>/vision` | yes | `{"v":1,"device":"Phone 12","mode":"ai"/"parts","label","sku","itemId","counts":{"dog":2},"total":2,"ts":ms}` |
| `<P>/vision/snap` | yes | JPEG data URL (480 px wide, ~15-35 KB) with boxes drawn |
| `<P>/vision/log` | no | same as `vision` plus `thumb` (160 px JPEG), one per send, feeds the history list |

Files: `camera.html`, `js/camera.js`, `css/camera.css`, `js/vendor/tf.min.js`, `js/vendor/coco-ssd.min.js`
(Apache-2.0, see `js/vendor/TFJS-LICENSE.md`), `models/ssdlite/` (weights; falls back to Google's copy if missing).
