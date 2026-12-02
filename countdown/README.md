# Countdown

Cel-shaded anime chronometer countdown timer drawn on a high-DPI shadow-DOM canvas stepped on SakugaFX's shared clock. Features individually spring-flipping mechanical split-flap digit tiles, three escalating visual phases (`calm` → `warn` → `urgent` with heartbeat ticks, rising `ゴゴゴゴ`, bouncing pebbles, and speed lines), a compact horizontal `bar` variant for sticky headers, a full detonation sequence at `00:00` (1-frame inversion, back-layer spiky burst, shards, corner puffs, smoke rings, `ドン!`, and animated checkmark), and a pink crescent slash on `cancel()`.

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/countdown/
```

`?embed=1` hides the heading and hint.

## Use it

`countdown.js` is the whole component: one file, no dependencies.

```html
<script src="countdown.js"></script>
<sakuga-countdown duration="300" label="Auto Submit" show-eta show-controls running></sakuga-countdown>
<sakuga-countdown variant="bar" duration="300" label="Submitting in" show-eta running></sakuga-countdown>
```

```js
const el = document.querySelector('sakuga-countdown');
el.addEventListener('sakuga:complete', (e) => console.log('DONE:', e.detail.reason));
el.addEventListener('sakuga:cancel', (e) => console.log('CANCELLED at', e.detail.remaining));
el.addEventListener('sakuga:phase', (e) => console.log('phase:', e.detail.phase));
```

| attribute | what it sets | default |
|---|---|---|
| `duration` | total countdown duration in seconds | `300` |
| `remaining` | optional initial or updated remaining seconds | `duration` |
| `label` | caption inside dial / bar | `Countdown` |
| `size` | `sm`, `md`, or `lg` (dial variant) | `md` |
| `variant` | `dial` or `bar` (compact horizontal strip) | `dial` |
| `tone` | calm phase color: `pri`, `green`, `blue`, or `acc` | `pri` |
| `warn-at` | warning threshold (seconds or `0..1` fraction) | `0.25` |
| `urgent-at` | urgent final-countdown threshold in seconds | `10` |
| `running` | auto-starts immediately on connect | off |
| `show-eta` | displays target clock `ETA HH:MM:SS` | off |
| `show-controls` | renders built-in Pause / Finish / Cancel buttons | off |
| `show-add` | shows `+1m` button inside built-in controls | off |
| `done-label`, `paused-label`, `cancelled-label`, `warn-label`, `urgent-label`, `eta-label`, `pause-label`, `resume-label`, `finish-label`, `cancel-label`, `add-label` | custom labels | English defaults |

### Slots

- `slot="actions"` — custom action buttons rendered below the dial
- `slot="bar-actions"` — compact action buttons rendered inside `variant="bar"`

### Properties, Methods & Events

- `duration`, `remaining`, `elapsed`, `progress` (`0..1`), `state` (`idle|running|paused|done|cancelled`), `phase` (`calm|warn|urgent|done|cancelled`), `formatted`, `etaText`
- `start(seconds?)`, `pause()`, `resume()`, `toggle()`, `addTime(deltaSeconds)`, `reset(seconds?)`, `finish(reason?)`, `cancel()`
- `sakuga:start`, `sakuga:tick`, `sakuga:phase`, `sakuga:pause`, `sakuga:resume`, `sakuga:cancel`, `sakuga:complete`
