# Ranking

Cel-shaded anime leaderboard and preference ranking deck built on SakugaFX's shared clock. Each row renders a slanted podium rank stamp (`#1` gold with crown & Ben-Day corner halftone screentone, `#2` lavender, `#3` pink), optional monogram avatar, inline preference micro-chips, a spring-animated two-tone cel meter bar with optional target tick notch, and a slanted delta stamp (`+18%`, `NEW`, `-4%`).

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/ranking/
```

`?embed=1` hides the heading and hint.

## Use it

`ranking.js` is the whole component: one file, no dependencies.

```html
<script src="ranking.js"></script>
<sakuga-ranking id="el" label="Top Features" unit=" calls"></sakuga-ranking>
```

```js
const el = document.querySelector('sakuga-ranking');
el.items = [
  {
    label: 'Overtime Compute',
    sub: '12 users',
    value: 184,
    delta: '+24%',
    tone: 'pri',
    tags: [{ label: 'Plan', tone: 'pri' }],
  },
];
el.addEventListener('select', (e) => console.log(e.detail));
```

| attribute / property | what it sets | default |
|---|---|---|
| `label` | deck title | empty |
| `unit` | suffix appended to numeric values | empty |
| `max` | explicit maximum value for bar scaling | max item value |
| `max-items` | limit visible rows | all |
| `champion-label` | slanted stamp on `#1` row | `TOP` |
| `show-rank` | show `#1/#2/#3` podium stamps (`"false"` hides) | `true` |
| `show-share` | show share percentage (`"false"` hides) | `true` |
| `show-avatars` | show monogram avatars for all rows | `false` |
| `compact` | denser row spacing | `false` |
| `tone` | default bar tone override | cycle |
| `selected` | pinned row index (`-1` for none) | `-1` |
| `empty-text` | stamp text shown when empty | `No ranking data` |
| `data` | JSON-encoded `items` array | empty |

## Methods & Events

- `replay()` — replays the staggered left slide-in wave, spring bar shoot-out, and `#1` kira glint.
- `select(index)` — pins row `index`, plays hit VFX (`カチッ`, or back-layer burst + shards + `ポン` on `#1`), and emits `select` & `change`.
- `clearSelection()` — unpins the selected row.
- `impact(index?)` — plays the full champion impact burst choreography.
- Events: `hover`, `select`, `change` (`{ index, item, rank, share, isTop, pinned }`).
- Keyboard: `ArrowUp`/`ArrowDown`, `Home`/`End`, `Enter`/`Space`, `Escape`.
