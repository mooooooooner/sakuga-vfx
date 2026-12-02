# Pet

Interactive cel-shaded anime desktop mascot (`Koma-Neko` and `Koma-Mecha`) drawn on a high-DPI canvas. Koma plays animated idle scenes in place. In **Floating Desktop Mode**, the pet also climbs between enabled components, responds to page events, and runs into random encounters.

## Run it

```sh
python3 -m http.server 8000     # from the repo folder
# open http://localhost:8000/pet/
```

`?embed=1` hides the heading, hint, and secondary demo button strip.

## Use it

`pet.js` is the whole component: one file, no dependencies.

```html
<script src="pet.js"></script>
<sakuga-pet name="Koma" character="neko"></sakuga-pet>
<sakuga-pet name="Koma-09" character="mecha" show-controls="false"></sakuga-pet>
```

```js
const el = document.querySelector('sakuga-pet');
el.pat();                         // headpat bounce, ^ ^ eyes, kira + hollow ポン (5x triggers Fever!)
el.jump();                        // anticipation crouch -> spring hop with dust puffs
el.dash(1);                       // crouch -> horizontal smear streak + speed lines + シュッ
el.celebrate();                   // backflip launch + back-layer burst + shards + ドン!
el.sleep();                       // toggles cozy sleeping pose with rising manga Zzz
el.say('Sakuga power!', 2400);    // pops spring-animated manga speech bubble
el.toggleFloat();                 // toggles Floating Desktop Mode
el.huntMouse();                   // starts a mouse chase while floating
el.playEncounter('box');          // replay mouse, star, yarn, butterfly, or box
el.playActivity('coffee');        // replay cook, tv, kibble, coffee, or laptop in place
el.perform('shiver', { mood: 'shocked', text: 'Whaaat?!', effect: 'shock' });
el.lookAt(buttonEl, 1800);        // temporarily gaze & face toward an element or { x, y }
el.setQuips({ neko: { pat: ['Nya~ ★'] } }); // override built-in quip bank (localized or custom)
el.reset();                       // resets position, physics, and idle mood

el.addEventListener('sakuga:pat', (e) => console.log('Combo:', e.detail.combo));
el.addEventListener('sakuga:mood', (e) => console.log('Mood:', e.detail.mood));
el.addEventListener('sakuga:toss', (e) => console.log('Thrown at:', e.detail.speed));
el.addEventListener('sakuga:float', (e) => console.log('Floating:', e.detail.floating));
el.addEventListener('sakuga:mouse-appear', (e) => console.log('Mouse on:', e.detail.surface));
el.addEventListener('sakuga:mouse-catch', (e) => console.log('Caught on:', e.detail.surface));
el.addEventListener('sakuga:star-collect', (e) => console.log('Star found on:', e.detail.surface));
el.addEventListener('sakuga:yarn-play', (e) => console.log('Yarn rolled on:', e.detail.surface));
el.addEventListener('sakuga:butterfly-follow', (e) => console.log('Butterfly spotted on:', e.detail.surface));
el.addEventListener('sakuga:box-open', (e) => console.log('Box opened on:', e.detail.surface));
el.addEventListener('sakuga:activity-end', (e) => console.log('Scene finished:', e.detail.kind));
el.addEventListener('sakuga:reaction', (e) => console.log('Reaction on:', e.detail.surface));
```

| attribute | what it sets | default |
|---|---|---|
| `name` | mascot nameplate and floating dock label | `Koma` |
| `character` | mascot variant: `neko` (spirit-cat) or `mecha` (visor-cat unit) | `neko` |
| `floating` | detaches mascot into fixed viewport desktop-pet mode | off (Stage Mode) |
| `overlay` | removes the stage placeholder when `floating`, leaving zero layout footprint | off |
| `mood` | expression state: `idle`, `happy`, `surprised`, `shocked`, `cry`, `starry`, `smug`, `angry`, `dizzy`, `love`, `sleep`, `dash`, `focused`, or `content` | `idle` |
| `autonomy` | enables idle wandering, naps, idle scenes, platform exploration, and random encounters (`"false"` disables) | on |
| `show-controls` | renders compact manga action pills and floating dock (`"false"` hides both) | on |
| `label` | accessible `aria-label` prefix for the interactive mascot button | `${name} desktop pet` |

### Platforms and random encounters

Every Sakuga component accepts the opt-in `pet-surface` attribute. Set `component.petSurface = true` to enable it at runtime and `component.petSurface = false` to disable it. Removing the attribute or setting it to `"false"` or `"0"` also disables it.

```html
<sakuga-card pet-surface>Animation desk</sakuga-card>
<sakuga-button pet-surface>Render</sakuga-button>
<section pet-surface>Another landing spot</section>
```

Enabled elements need a visible top edge, headroom, and a reachable route in the current viewport. Floating panels such as dialogs use their visible panel while open. A full-height drawer has its top edge at the viewport ceiling, where there is no room to land. Normal HTML panels also accept `pet-surface` and the earlier `data-sakuga-pet-surface` marker. Mark the element in the same document or shadow root as the pet.

Koma can chase a mouse, collect a fallen star, bat and chase a yarn ball, follow a butterfly, or pounce on a surprise box. Encounters can happen on the viewport floor when there are no reachable platforms. Completion events report the component or panel in `detail.surface`, or `null` for the floor.

Choose **Chase Mouse** or use **Replay a scene** while floating in the standalone demo. Manual encounters work with `autonomy="false"`. Patting or dragging takes over from the current encounter. Disabling or moving a platform ends routes that use it and detaches the pet from that platform.

### Idle scenes

Koma stirs tuna soup until it boils, watches a little antenna TV through a plot twist, crunches through a bowl of kibble, sips a steaming mug of coffee, or taps away on a tiny laptop. Both characters have their own lines and expressions. In floating mode, Koma can play the scene on the viewport floor or the component where it is already perched.

`playActivity('cook' | 'tv' | 'kibble' | 'coffee' | 'laptop')` starts a scene in either mode, including with `autonomy="false"`. It returns `false` if the scene is unknown or Koma is airborne or being held. Listen for `sakuga:activity-start` and `sakuga:activity-end` to get `{ kind, surface, automatic }`. The end event fires when the scene plays through. A pat, drag, or new action takes over from the current scene.

### React to a button or component event

```html
<sakuga-card id="render-deck" pet-surface>Render deck</sakuga-card>
<button id="render-cut" type="button">Render Cut</button>
```

```js
document.querySelector('#render-cut').addEventListener('click', () => {
  el.reactTo(document.querySelector('#render-deck'), {
    text: 'Render’s in the can! ★',
    mood: 'starry',
    action: 'cheer',
    duration: 2400,
    effect: 'sparkle',
  });
});
```

`reactTo(target, options)` uses the same surface routes as floating encounters (with high-jump and full wall-climb support so Koma can reach cards anywhere in the viewport). Koma climbs to a reachable `pet-surface` target (or any element when `force: true`), then plays the expression, optional `action` (`hop`, `shiver`, `nod`, `slump`, `cheer`, `poke`, `spin`), VFX, and speech bubble. It reacts in place in Stage Mode, with reduced motion, or if the target becomes unreachable. A newer interaction takes over while Koma is en route.

The options include any supported `mood`, a duration in milliseconds (400–10000, default 2400), an optional `action`, `force` (allow climbing onto an element even without `pet-surface`), and an `effect` of `sparkle`, `ticks`, `impact`, `shock`, `tears`, `hearts`, `anger`, `celebrate`, `sweat`, or `none` (defaults automatically to a matching effect for the mood). When the reaction plays, `sakuga:reaction` reports `{ target, surface, mood, text }`. For an in-place reply, `surface` is `null`. Try **Render Cut**, **Preview Cut**, and **Shocked!** in the standalone demo.

### Dark themes & bubble styling

- Character fur, ink outlines, and cel shading read `--sk-pet-body` (default `--sk-card`), `--sk-pet-ink` (default `--sk-ink`), and `--sk-pet-shade` (default `--sk-soft`), so dark-mode themes can keep Koma bright and crisp without inverting the artwork.
- Customize bubble width and font style with `--sk-pet-bubble-max` (default `224px`) and `--sk-pet-bubble-style` (default `italic`).

### Keyboard & Reduced Motion

- Focus the mascot hitbox (`Tab`) and press `Enter`/`Space` to pat, `ArrowLeft`/`ArrowRight` to dash, `ArrowUp`/`J` to jump, `S` to toggle sleep, or `F` to toggle Floating Desktop Mode.
- With `prefers-reduced-motion`, manual idle scenes hold a static illustration and reactions play in place with an immediate mood and speech bubble.
- Customize stage dimensions with `--sk-pet-width` (default `320px`) and `--sk-pet-height` (default `210px`), and theme colors with standard `--sk-*` CSS variables.
