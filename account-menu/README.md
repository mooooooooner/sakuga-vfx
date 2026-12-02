# Account Menu

Compact cel-shaded identity and live-status capsule designed for application headers. Collapses connection status, user avatar/name, role badge, utility actions, live cache/count chips, checkable preferences, and destructive sign-out into one calm control at rest.

Clicking squashes the capsule and springs open a halftone-cornered manga speech-bubble card:
- Hovering or navigating with Arrow keys slides a cel-shaded highlight capsule with velocity-coupled vertical stretch.
- Normal actions pop with pink wedges, dust puff, kira glint, and hollow `カチッ`.
- Checkable rows pop a spring SVG checkmark with kira glint and hollow `ポン`.
- Danger actions slice across the row with a pink crescent slash, crystal shards, impact inversion frame, panel jolt, and hollow `ドン`.
- Calling `pulseStatus()` (or transitioning `status` to `online`) pops the avatar medallion with an expanding ring, ticks, and kira glint.

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/account-menu/
```

`?embed=1` hides the heading and hint.

## Use it

`account-menu.js` is the whole component: one file, no dependencies.

```html
<script src="account-menu.js"></script>
<sakuga-account-menu
  name="Alex Chen"
  handle="@alex"
  badge="Admin"
  badge-tone="purple"
  status="online"
  status-label="OA Online"
  status-text="OA Connected · Alex Chen"
  align="end"
  compact
>
  <optgroup label="Workspace">
    <option value="tokens" data-icon="key" data-desc="Manage API keys">MCP Tokens</option>
    <option value="cache" data-icon="trash" data-badge="6" data-badge-tone="pri">Clear Cache</option>
  </optgroup>
  <hr>
  <option value="logout" data-icon="logout" data-danger>Sign Out</option>
</sakuga-account-menu>
```

### Attributes

| attribute | what it sets | default |
|---|---|---|
| `name` | display name and auto-initials source | `Account` |
| `handle` / `meta` | secondary identity text in banner | none |
| `avatar` | optional avatar image URL (falls back to initials) | none |
| `initials` | explicit 1–2 char monogram override | auto |
| `avatar-tone` | `pri`, `purple`, `acc`, `blue`, `green`, `orange`, `ink`, or CSS color | `pri` |
| `badge` / `badge-tone` | slanted role stamp chip in the banner | none / `purple` |
| `status` | `online`, `ready`, `offline`, `warn`, `busy`, or `none` | `none` |
| `status-label` | compact status subline in the trigger capsule | none |
| `status-text` | full status stamp text inside the banner | `status-label` |
| `align` | horizontal menu alignment (`start` or `end`) | `end` |
| `compact` | compact 38px header-friendly sizing | off |
| `disabled` | disables trigger and closes menu | off |
| `hide-label-mobile` | collapses trigger text below `520px` to avatar + dot + chevron | off |

### `<option>` item attributes

`value`, `data-icon` (`user`, `key`, `trash`, `lock`, `logout`, `sun`, `moon`, `settings`, `shield`, `check`, `refresh`, `bolt`, `copy`, `edit`, `bell`, `help`, `sparkles`, `sliders`, `layers`, `database`, or short glyph), `data-desc`, `data-badge`, `data-badge-tone`, `data-shortcut`, `data-checkable`, `data-checked`, `data-keep-open`, `data-danger`, `data-divider`, `disabled`.

### Properties, methods & events

| member | type | description |
|---|---|---|
| `open` | property | boolean open state |
| `items` | property | read or assign normalized item descriptors |
| `show()`, `hide(restoreFocus)`, `toggle()` | method | open, close, or toggle panel |
| `pulseStatus()` | method | pops avatar medallion with ring, ticks, and kira glint |
| `select` | event | `{ value, label, index, item, checked }` (bubbles + composed) |
| `sakuga:open`, `sakuga:close` | event | lifecycle events |
