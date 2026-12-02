# Popover

Anchored manga speech-bubble popover for rich interactive content (grids, toggles, forms, companion controls). Plain crisp ink-bordered trigger at rest (or any custom `slot="trigger"`). Opening pops a spring-animated speech bubble with a ring off the trigger, chevron flip, subtle manga tilt settle, delayed side smoke puffs, and pink corner wedges. Closing shrinks briskly on a stiff spring — never by fading opacity.

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/popover/
```

`?embed=1` hides the heading and hint.

## Use it

`popover.js` is the whole component: one file, no dependencies.

```html
<script src="popover.js"></script>
<sakuga-popover label="Quick Panel" heading="Companion" subtitle="Actions & settings" align="end" halftone close-button compact>
  <span slot="icon">★</span>
  <div>Any rich interactive controls go here.</div>
  <div slot="footer">Footer controls</div>
</sakuga-popover>
```

### Attributes

| attribute | what it sets | default |
|---|---|---|
| `label` | default trigger label and fallback `aria-label` | `Options` |
| `heading` | header banner title | none |
| `subtitle` | header banner subtitle | none |
| `align` | horizontal alignment (`start`, `center`, `end`) | `start` |
| `side` | preferred vertical side (`auto`, `bottom`, `top`) | `auto` |
| `width` | panel width CSS length (clamped to viewport) | `296px` |
| `open` | controlled/reflected open state | off |
| `disabled` | disables trigger and closes panel | off |
| `compact` | compact 38px header-friendly trigger sizing | off |
| `trigger-variant` | `default`, `surface`, or `ghost` | `default` |
| `dot` / `dot-tone` | optional status dot on the default trigger | off / `green` |
| `halftone` | adds flat two-tone halftone corner dots to header | off |
| `close-button` | shows a cel-shaded close button in header | off |
| `hide-label-mobile` | hides trigger text below `520px` | off |

### Slots

- `slot="trigger"` — custom trigger element (receives ARIA state + micro-pop spring)
- `slot="icon"` — icon inside the default trigger button
- `slot="header"` — replaces default `heading` / `subtitle` markup
- `slot="header-extra"` — right-aligned control beside the header title
- default slot — scrollable popover body
- `slot="footer"` — auto-hiding footer row separated by a dashed divider

### Properties, methods & events

| member | type | description |
|---|---|---|
| `open` | property | boolean open state |
| `show()`, `hide(restoreFocus)`, `toggle()` | method | open, close, or toggle panel |
| `pulse()` | method | plays a subtle spring pop, pink ticks, and kira glint on the trigger |
| `open`, `close` | event | lifecycle events when panel opens or closes |
| `sakuga:open`, `sakuga:close` | event | detailed open/close events |
