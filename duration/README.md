# Duration

Cel-shaded anime chronometer duration selector with quick preset stamp chips, a spring-sliding active capsule, tactile mechanical split-flap `HH:MM:SS` drum columns (buttons, direct numeric input, mouse wheel, vertical swipe, and Arrow/Page keys), carry/borrow domino pops, min/max recoil guard with crystal shards, halftone sweet-spot scrubber bar, and live ETA clock preview.

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/duration/
```

`?embed=1` hides the heading and hint.

## Use it

`duration.js` is the whole component: one file, no dependencies.

```html
<script src="duration.js"></script>
<sakuga-duration
  value="300"
  min="10"
  max="1800"
  step="15"
  recommended-min="180"
  recommended-max="900"
  label="Delay Before Submit"
  recommended-label="Recommended"
  show-eta
></sakuga-duration>
```

```js
const el = document.querySelector('sakuga-duration');
el.addEventListener('change', (e) => console.log(e.detail.seconds, e.detail.formatted));
el.addEventListener('sakuga:reject', (e) => console.log('out of bounds:', e.detail.reason));
```

| attribute | what it sets | default |
|---|---|---|
| `value` | duration in seconds (or `MM:SS` / `HH:MM:SS`) | `300` |
| `min` / `max` | allowed seconds bounds | `10` / `3600` |
| `step` | scrubber bar snapping interval in seconds | `15` |
| `label` | header caption and accessible group name | `Duration` |
| `presets` | comma-separated seconds or `sec:label` pairs | `60,180,300,600,900,1800` |
| `presets-label` | optional caption above preset bar | empty |
| `show-hours` | `auto`, `true`, or `false` | `auto` |
| `show-eta` | displays live target wall-clock `ETA HH:MM:SS` | off |
| `no-bar` | hides bottom proportion scrubber bar | off |
| `recommended-min` / `recommended-max` | highlights a halftone sweet-spot range on the bar | none |
| `recommended-label` | pill text centered below the bar | empty |
| `eta-label`, `min-label`, `max-label` | custom text labels | `ETA` / auto |
| `unit-h`, `unit-m`, `unit-s` | drum unit captions and badge suffixes | `HR` / `MIN` / `SEC` |
| `compact` | tighter sizing for dialogs and side panels | off |
| `disabled` | disables all interaction | off |
| `name` | form field name (submits seconds string) | none |

### Properties, Methods & Events

- `seconds` (number) / `value` (string seconds) / `formatted` (`MM:SS` or `HH:MM:SS`) / `etaText`
- `presets` — get/set array of `{ seconds, label }`
- `set(seconds, instant?)`, `add(deltaSeconds)`, `pulse()`, `reject(reason?)`
- `input` (`{ seconds, value, formatted }`)
- `change` (`{ seconds, value, formatted, source }`)
- `sakuga:reject` (`{ reason, attempted, bound }`)
