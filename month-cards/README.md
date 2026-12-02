# Month Cards

Cel-shaded manga monthly / period telemetry card deck built on SakugaFX's shared clock. Each card renders an ink-outlined panel with a 4-level intensity top strip (`lv0`..`lv3`), halftone corner screentone on peak/high months, a framed italic month stamp, slanted `PEAK` or MoM delta stamp, italic hero KPI readout, optional high-DPI cel-shaded daily rhythm sparkline canvas, and a stacked cel-shaded composition meter with optional target-cap marker.

On data load or `replay()`, cards pop in along a brisk staggered spring wave while sparkline bars sweep upward left-to-right and stacked meters shoot across, finishing with speed lines, pink ticks, and a `kira` glint on the `#1` peak card. Hovering or focusing lifts a card and springs open an auto-flipping manga speech-bubble breakdown callout; clicking pins the card with dust `puff`s, pink `ticks`, and hollow `カチッ` (or a back-layer impact `burst`, `shards`, twin `kira` glints, and hollow `ポン` on the `#1` peak card).

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/month-cards/
```

`?embed=1` hides the heading and hint.

## Use it

`month-cards.js` is the whole component: one file, no dependencies.

```html
<script src="month-cards.js"></script>
<sakuga-month-cards id="el" unit="h" target="36" target-label="Cap 36h"></sakuga-month-cards>
```

```js
const el = document.querySelector('sakuga-month-cards');
el.items = [
  {
    month: '2026-08',
    value: 34.5,
    sub: '12 days',
    meta: 'avg 2.88h/d',
    delta: '+8.5h',
    segments: [
      { label: 'Workday', value: 21.5, tone: 'blue' },
      { label: 'Weekend', value: 9.0, tone: 'purple' },
      { label: 'Holiday', value: 4.0, tone: 'orange' },
    ],
    spark: [2.0, 2.5, 1.5, 3.5, { value: 5.5, peak: true }, 0, 2.5, 3.0],
    details: [{ label: 'Peak day', value: '08-15 (5.50 h)', tone: 'acc' }],
  },
];
el.addEventListener('select', (e) => console.log(e.detail));
```

## Attributes & Properties

| attribute / property | what it sets | default |
|---|---|---|
| `unit` | suffix appended to numeric readouts (e.g. `h`, `%`) | empty |
| `scale` | meter scaling: `max` (proportional to max/target) or `share` (100% composition) | `max` |
| `target` | optional reference cap/threshold drawn as a vertical marker notch on each meter | `0` (off) |
| `target-label` / `targetLabel` | legend label for the target marker | formatted `target` |
| `peak-label` / `peakLabel` | slanted stamp text on the `#1` peak card | `PEAK` |
| `empty-text` / `emptyText` | placeholder shown when `items` is empty | `No monthly data yet` |
| `legend-hint` / `legendHint` | left-side legend caption when no segments are supplied | empty |
| `share-label` / `shareLabel` | share label shown in callout & fallback breakdown | `share` |
| `selected` | pinned card index (`-1` for none) | `-1` |
| `compact` | denser card sizing & spacing | `false` |
| `show-legend` / `showLegend` | show the bottom intensity & segment legend (`"false"` hides it) | `true` |
| `data` | JSON-encoded `items` array | empty |

## Item Shape

Each entry in `el.items` accepts `{ month?, label?, badge?, year?, value, valueText?, sub?, meta?, delta?, deltaTone?, max?, tone?, peak?, segments?, spark?, details? }`.

- `segments`: `[{ label, value, tone? }]` — drives the stacked cel composition bar, micro chips, callout breakdown, and footer legend.
- `spark`: array of numbers or `{ value, tone?, peak?, rest? }` — drives the high-DPI cel-shaded rhythm sparkline canvas.
- `details`: `[{ label, value, tone? }]` — extra key-value rows shown in the speech-bubble callout.

## Methods & Events

- `replay()` — replays the staggered wave entrance, stacked bar spring fill, and mini sparkline sweep.
- `select(index)` — pins card `index`, opens its callout, plays hit VFX, and emits `select` & `change`.
- `clearSelection()` — unpins the selected card and closes the callout.
- `impact(index?)` — plays the full peak impact burst choreography on `index` (or pinned / `#1` peak card).
- Events: `select`, `change` (`{ index, item, ratio, share, isPeak, pinned }`), and `hover` (`{ index, item }`).
- Keyboard: `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`, `Home`/`End` to move between cards; `Enter`/`Space` to pin/unpin; `Escape` to clear.
