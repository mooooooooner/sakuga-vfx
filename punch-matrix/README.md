# Punch Matrix

Cel-shaded anime 7×24 Weekday × Hour activity heatmap matrix drawn on a high-DPI shared-clock shadow-DOM canvas. Includes top 24-hour and right weekday marginal rhythm spark-bars, diagonal hatched weekend zero cells, Ben-Day halftone screentone on the `#1` peak slot, a diagonal spring-wave entrance, a spring-gliding crosshair scrubber, an auto-flipping manga speech-bubble callout, and peak back-layer impact bursts (`ポン` + shards + twin kira glints).

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/punch-matrix/
```

`?embed=1` hides the heading and hint.

## Use it

`punch-matrix.js` is the whole component: one file, no dependencies.

```html
<script src="punch-matrix.js"></script>
<sakuga-punch-matrix id="el" label="Activity Rhythm" unit=" hits"></sakuga-punch-matrix>
```

```js
const el = document.querySelector('sakuga-punch-matrix');
el.matrix = [/* 7 rows × 24 hour counts */];
el.tops = [/* optional 7×24 top-feature labels shown inside the speech bubble */];
el.addEventListener('select', (e) => console.log(e.detail));
el.replay();
el.impact();
```

| attribute / property | what it sets | default |
|---|---|---|
| `label` | panel title & accessible `aria-label` | empty |
| `unit` | suffix appended to counts (e.g. `' hits'`, `'次'`) | empty |
| `tone` | color palette: `pri`, `acc`, `green`, `amber`, `blue` | `pri` |
| `peak-label` / `peakLabel` | slanted stamp text on the `#1` hottest slot | `PEAK` |
| `show-marginals` / `showMarginals` | toggle top 24h & right weekday rhythm bar strips (`"false"` hides) | `true` |
| `show-legend` / `showLegend` | toggle Less/More swatch legend (`"false"` hides) | `true` |
| `compact` | denser padding and cell height | `false` |
| `empty-text` / `emptyText` | stamp text shown when all cells are zero or empty | `No activity data` |
| `matrix` *(prop)* | `number[][]` grid values | `[]` |
| `rowLabels` / `colLabels` *(prop)* | custom row and column labels | `Mon..Sun`, `00..23` |
| `tops` *(prop)* | optional `string[][]` detail subtitle per cell | `[]` |

## Methods & Events

- `replay()` — replays the diagonal spring-wave entrance and marginal bar shoot-out.
- `select(row, col)` — pins a cell, elevates it, pops the speech-bubble callout, fires VFX, and emits `select` & `change`.
- `clearSelection()` — unpins the current cell.
- `impact()` — fires the full back-layer impact burst on the pinned or `#1` peak slot.
- Events: `hover`, `select`, `change` (`{ row, col, rowLabel, colLabel, value, percent, total, isPeak, top, pinned }`).
- Keyboard: `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight`, `Home`/`End`, `Enter`/`Space`, `Escape`.
