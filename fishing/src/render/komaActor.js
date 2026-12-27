// Enhanced Cel-Shaded Koma-Neko & Koma-Mecha Fishing Actor (derived from Sakuga Pet's iconic style)
// Supports spring ears/tail/scarf/bell, cursor & bobber eye tracking, headpat Fever combo,
// equipped fishing hat & creel rendering, bent fishing rod animation, Titan Mech arm, and Ghost Cat clones!

import { imageBank } from './imageBank.js';
import { gearAssetPath, SET_MAP } from '../data/sets.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a);
const lerp = (a, b, t) => a + (b - a) * t;

class MiniSpring {
  constructor(x = 0, k = 280, d = 19) {
    this.x = x; this.v = 0; this.to = x; this.k = k; this.d = d;
  }
  step(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) return this.x;
    const sdt = Math.min(dt, 0.08);
    for (let n = Math.ceil(sdt / 0.008), h = sdt / n; n--;) {
      this.v += (-this.k * (this.x - this.to) - this.d * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

// Lazily baked static Path2Ds shared across all Koma draws (avoids ~8 Path2D allocs per actor per frame)
let _komaPaths = null;
function getKomaPaths() {
  if (_komaPaths) return _komaPaths;
  if (typeof Path2D !== 'function') return null;
  const body = new Path2D();
  body.moveTo(-14, -24);
  body.bezierCurveTo(-20, -17, -20, -4, -10, -3);
  body.lineTo(10, -3);
  body.bezierCurveTo(20, -4, 20, -17, 14, -24);
  body.closePath();

  const head = new Path2D();
  head.moveTo(0, -61);
  head.bezierCurveTo(16, -61, 25.5, -51, 25.5, -39);
  head.bezierCurveTo(25.5, -27, 17, -21, 0, -21);
  head.bezierCurveTo(-17, -21, -25.5, -27, -25.5, -39);
  head.bezierCurveTo(-25.5, -51, -16, -61, 0, -61);
  head.closePath();

  const earOut = {};
  const earIn = {};
  const mechaEar = {};
  for (const side of [-1, 1]) {
    const eo = new Path2D();
    eo.moveTo(-side * 7.5, 2);
    eo.quadraticCurveTo(side * 2, -16, side * 7.5, -21);
    eo.quadraticCurveTo(side * 12.8, -8, side * 9, 7);
    eo.closePath();
    earOut[side] = eo;

    const ei = new Path2D();
    ei.moveTo(-side * 2.5, 1);
    ei.quadraticCurveTo(side * 2.8, -10.5, side * 5.6, -14.2);
    ei.quadraticCurveTo(side * 8.4, -5.5, side * 5.5, 4);
    ei.closePath();
    earIn[side] = ei;

    const me = new Path2D();
    me.moveTo(-side * 7.5, 4);
    me.lineTo(side * 6.5, -19);
    me.lineTo(side * 10, 6);
    me.closePath();
    mechaEar[side] = me;
  }

  const torso = new Path2D();
  torso.roundRect(-16, -24, 32, 21, [6, 6, 9, 9]);

  const helm = new Path2D();
  helm.roundRect(-26, -60, 52, 39, [16, 16, 14, 14]);

  const collar = new Path2D();
  collar.moveTo(-15.5, -24.5);
  collar.quadraticCurveTo(0, -18.5, 15.5, -24.5);
  collar.quadraticCurveTo(17.5, -20.5, 14.5, -17.5);
  collar.quadraticCurveTo(0, -12.5, -14.5, -17.5);
  collar.quadraticCurveTo(-17.5, -20.5, -15.5, -24.5);
  collar.closePath();

  _komaPaths = { body, head, earOut, earIn, mechaEar, torso, helm, collar };
  return _komaPaths;
}

const PAL = {
  body: '#ffffff',
  shade: '#c2bdff',
  line: '#1d1a4a',
  pri: '#8f8df7',
  acc: '#ff5fa8',
  deepPink: '#d93d84',
  amber: '#ff9b54',
  sky: '#4bb3ff',
  red: '#ff4365',
};

export class KomaActor {
  constructor() {
    this.t = 0;
    this.mood = 'idle';
    this.moodTimer = 0;
    this.sqY = new MiniSpring(1, 340, 18);
    this.tilt = new MiniSpring(0, 220, 16);
    this.rodAngle = new MiniSpring(-0.55, 200, 15);
    this.rodBend = new MiniSpring(0, 180, 12);
    this.earL = new MiniSpring(0, 260, 14);
    this.earR = new MiniSpring(0, 260, 14);
    this.bell = new MiniSpring(0, 200, 11);
    this.lookX = new MiniSpring(0.5, 160, 18);
    this.lookY = new MiniSpring(0, 160, 18);
    this.creelBounce = new MiniSpring(1, 320, 16);

    this.blinkT = 2.4;
    this.blinking = false;
    this.patCombo = 0;
    this.patResetT = 0;
    this.speech = '';
    this.speechT = 0;
    this.speechPriority = 0;

    // Trail buffer for Cyber Overclock / Fever / Chrono afterimages
    this.afterimages = [];
    this.afterimageAcc = 0;

    // Scarf ribbon chain
    this.scarf = Array.from({ length: 5 }, (_, i) => ({ x: -12 - i * 8, y: -22 + i * 1.4 }));
  }

  say(text, dur = 2.6, priority = 1) {
    if (this.speechT > 0 && priority < this.speechPriority) return;
    this.speech = text;
    this.speechT = dur;
    this.speechPriority = priority;
  }

  setMood(mood, dur = 1.8) {
    this.mood = mood;
    this.moodTimer = dur;
  }

  pat() {
    this.patCombo = Math.min(5, this.patCombo + 1);
    this.patResetT = 3.2;
    this.sqY.x = 0.72;
    this.sqY.v = 3.8;
    this.earL.v = -12;
    this.earR.v = 12;
    this.bell.v = 10;
    this.setMood(this.patCombo >= 5 ? 'starry' : 'happy', 1.6);
    const lines = ['Nya~ ♪', '呼噜呼噜~ ★', '摸头加速钓鱼！', '好舒服喵~', 'FEVER 充能满啦!! ★'];
    this.say(lines[Math.min(lines.length - 1, this.patCombo - 1)], 1.8);
    const fever = this.patCombo >= 5;
    if (fever) this.patCombo = 0;
    return { combo: fever ? 5 : this.patCombo, triggeredFever: fever };
  }

  bounceCreel() {
    this.creelBounce.x = 1.24;
    this.creelBounce.v = -2.2;
  }

  step(dt, fishingPhase, feverActive, pointerNorm, overclockStacks) {
    this.t += dt;
    if (this.moodTimer > 0) {
      this.moodTimer -= dt;
      if (this.moodTimer <= 0) this.mood = 'idle';
    }
    if (this.speechT > 0) {
      this.speechT = Math.max(0, this.speechT - dt);
      if (this.speechT <= 0) this.speechPriority = 0;
    }
    if (this.patResetT > 0) {
      this.patResetT -= dt;
      if (this.patResetT <= 0) this.patCombo = 0;
    }

    // Blink
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blinking = !this.blinking;
      this.blinkT = this.blinking ? 0.11 : 2.1 + Math.random() * 2.8;
    }

    // Rod pose targets by fishing phase
    if (fishingPhase === 'idle') {
      this.rodAngle.to = -0.95;
      this.rodBend.to = 0;
      this.tilt.to = Math.sin(this.t * 1.4) * 0.03;
    } else if (fishingPhase === 'casting') {
      this.rodAngle.to = -0.15;
      this.rodBend.to = 0.35;
      this.tilt.to = 0.14;
    } else if (fishingPhase === 'waiting') {
      this.rodAngle.to = -0.46 + Math.sin(this.t * 2.2) * 0.04;
      this.rodBend.to = 0.08 + Math.sin(this.t * 2.8) * 0.03;
      this.tilt.to = 0.04;
    } else if (fishingPhase === 'biting') {
      this.rodAngle.to = -0.92 + Math.sin(this.t * 36) * 0.06;
      this.rodBend.to = 0.92 + Math.sin(this.t * 28) * 0.15;
      this.tilt.to = -0.22;
    } else if (fishingPhase === 'cooldown') {
      this.rodAngle.to = -0.96 + Math.sin(this.t * 10) * 0.05;
      this.rodBend.to = 0.42;
      this.tilt.to = -0.14;
    } else {
      this.rodAngle.to = -0.78;
      this.rodBend.to = 0.15;
      this.tilt.to = -0.06;
    }

    this.lookX.to = pointerNorm ? clamp((pointerNorm.x - 0.18) * 1.6, -0.8, 1.0) : 0.7;
    this.lookY.to = pointerNorm ? clamp((pointerNorm.y - 0.56) * 1.4, -0.7, 0.7) : 0.2;

    this.sqY.step(dt);
    this.tilt.step(dt);
    this.rodAngle.step(dt);
    this.rodBend.step(dt);
    this.earL.step(dt);
    this.earR.step(dt);
    this.bell.step(dt);
    this.lookX.step(dt);
    this.lookY.step(dt);
    this.creelBounce.step(dt);

    // Scarf breeze wave
    const wind = feverActive ? 2.4 : 1 + overclockStacks * 0.25;
    for (let i = 0; i < this.scarf.length; i++) {
      this.scarf[i].x = -12 - i * 7.8;
      this.scarf[i].y = -21 + i * 1.5 + Math.sin(this.t * 5.2 * wind - i * 0.9) * (1.8 + i * 0.9);
    }

    // Afterimages when Fever or Overclock active
    if (feverActive || overclockStacks >= 2) {
      this.afterimageAcc += dt;
      if (this.afterimageAcc >= 0.14) {
        this.afterimageAcc = 0;
        this.afterimages.push({ t: 0, life: 0.34, tilt: this.tilt.x, sq: this.sqY.x, col: feverActive ? '#ff5fa8' : '#2be3ff' });
      }
    }
    for (const a of this.afterimages) a.t += dt;
    this.afterimages = this.afterimages.filter((a) => a.t < a.life);
  }

  /**
   * Draws Koma, equipped hat, equipped creel, equipped rod, and returns the exact rod tip (canvas coords)
   * so stageCanvas can anchor the fishing line seamlessly to the rod tip!
   */
  draw(g, cx, cy, scale, opts = {}) {
    const {
      character = 'neko',
      equipped = {},
      stats = null,
      fishingPhase = 'idle',
      feverActive = false,
      ghostAlpha = 1,
      ghostTint = null,
      showCreel = true,
      showRod = true,
      overrideRodBend = null,
      hideTitanArm = false,
    } = opts;

    const pal = ghostTint
      ? { ...PAL, body: '#dffcff', shade: '#8ff0ff', line: '#2a5a9e', acc: '#7ef9ff', pri: '#9f8cff' }
      : PAL;

    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);
    if (ghostAlpha < 1) g.globalAlpha *= ghostAlpha;

    // 1. Equipped Creel on dock behind/left of Koma
    if (showCreel) {
      this._drawCreel(g, equipped.creel);
    }

    // 2. Fever / Overclock Anime Afterimages (main Koma only — never on helper clones!)
    if (!ghostTint && ghostAlpha >= 0.99) {
      for (const af of this.afterimages) {
        const k = 1 - af.t / af.life;
        g.save();
        g.globalAlpha *= k * 0.32;
        g.translate(-12 * (1 - k), -4 * (1 - k));
        g.rotate(af.tilt);
        g.fillStyle = af.col;
        g.beginPath();
        g.ellipse(0, -34, 24, 30, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    }

    // 3. Titan Submarine 7pc Hydraulic Mech Fishing Arm behind Koma (skipped if set05 renderer draws its full rig)
    if (!ghostTint && !hideTitanArm && stats?.visualTags?.has('titan_mech_arm')) {
      this._drawTitanMechArm(g, fishingPhase);
    }

    // 4. Shadow under feet
    g.fillStyle = 'rgba(29, 26, 74, 0.22)';
    g.beginPath();
    g.ellipse(0, 2, 23, 6.5, 0, 0, TAU);
    g.fill();

    // 5. Fever glowing ground aura ring
    if (!ghostTint && feverActive) {
      g.save();
      const pulse = 1 + Math.sin(this.t * 14) * 0.08;
      g.strokeStyle = '#ff5fa8';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(0, 0, 32 * pulse, 10 * pulse, 0, 0, TAU);
      g.stroke();
      g.restore();
    }

    // 6. Main Squash-Stretch & Tilt Transform
    const sy = clamp(this.sqY.x, 0.68, 1.32);
    const sx = 1 / Math.sqrt(sy);
    const breath = Math.sin(this.t * 3.1) * 0.016;

    g.save();
    g.rotate(this.tilt.x);
    g.scale(sx - breath, sy + breath);

    // Fluttering Scarf Ribbon behind body
    this._drawScarfRibbon(g, pal, stats?.visualTags?.has('wind_trail'));

    // Draw Character Body (Koma-Neko or Koma-Mecha)
    const hasHat = !!equipped.hat;
    if (character === 'mecha') {
      this._drawMecha(g, pal, fishingPhase, feverActive, hasHat);
    } else {
      this._drawNeko(g, pal, fishingPhase, feverActive, hasHat);
    }

    // 7. Equipped Hat worn jauntily between Koma's ears (ears stay clearly visible!)
    if (equipped.hat) {
      const hatImg = imageBank.get(gearAssetPath(equipped.hat.setId, 'hat'));
      if (hatImg) {
        g.save();
        g.translate(0, -64.5);
        g.rotate((this.earL.x - this.earR.x) * 0.04 + this.tilt.x * 0.25);
        // Subtle cel shadow brim underneath hat so it seats solidly on head
        g.fillStyle = 'rgba(29, 26, 74, 0.16)';
        g.beginPath();
        g.ellipse(0, 6.5, 16, 4.2, 0, 0, TAU);
        g.fill();
        const hw = 40;
        const hh = 40;
        g.drawImage(hatImg, -hw / 2, -hh * 0.72, hw, hh);
        g.restore();
      }
    }

    // 8. Fishing Rod in front paw — compute world tip position!
    let rodTipLocal = { x: 70, y: -62 };
    if (showRod) {
      rodTipLocal = this._drawRod(g, equipped.rod, overrideRodBend ?? this.rodBend.x, fishingPhase, feverActive, pal);
    }

    g.restore(); // end squash/tilt
    g.restore(); // end actor transform

    // Convert rodTipLocal back into canvas coordinates accurately
    const cos = Math.cos(this.tilt.x);
    const sin = Math.sin(this.tilt.x);
    const lx = rodTipLocal.x * (sx - breath);
    const ly = rodTipLocal.y * (sy + breath);
    return {
      tipX: cx + (lx * cos - ly * sin) * scale,
      tipY: cy + (lx * sin + ly * cos) * scale,
    };
  }

  _drawCreel(g, creelGear) {
    const b = clamp(this.creelBounce.x, 0.82, 1.3);
    g.save();
    g.translate(-46, 2);
    g.scale(1 / Math.sqrt(b), b);
    g.fillStyle = 'rgba(29,26,74,0.18)';
    g.beginPath();
    g.ellipse(0, 0, 17, 5, 0, 0, TAU);
    g.fill();
    if (creelGear) {
      const img = imageBank.get(gearAssetPath(creelGear.setId, 'creel'));
      if (img) {
        g.drawImage(img, -23, -44, 46, 46);
        g.restore();
        return;
      }
    }
    // Starter cute woven basket
    g.fillStyle = '#e8b974';
    g.strokeStyle = PAL.line;
    g.lineWidth = 2.4;
    g.beginPath();
    g.roundRect(-14, -26, 28, 25, [6, 6, 10, 10]);
    g.fill();
    g.stroke();
    g.fillStyle = '#c98f46';
    g.fillRect(-13, -15, 26, 4);
    g.restore();
  }

  _drawTitanMechArm(g, phase) {
    const flex = phase === 'biting' ? -0.35 : Math.sin(this.t * 2.5) * 0.06;
    g.save();
    g.translate(-12, -24);
    g.rotate(flex);
    g.strokeStyle = PAL.line;
    g.lineWidth = 2.6;
    g.fillStyle = '#f2b824';
    // Shoulder mount
    g.beginPath();
    g.roundRect(-14, -18, 22, 16, 5);
    g.fill(); g.stroke();
    // Upper hydraulic boom
    g.beginPath();
    g.roundRect(-6, -42, 13, 30, 4);
    g.fill(); g.stroke();
    // Cyan glowing core joint
    g.fillStyle = '#42f2d0';
    g.beginPath();
    g.arc(0, -42, 6, 0, TAU);
    g.fill(); g.stroke();
    // Forearm piston reaching forward
    g.fillStyle = '#ffd659';
    g.beginPath();
    g.roundRect(-2, -48, 36, 10, 4);
    g.fill(); g.stroke();
    g.restore();
  }

  _drawScarfRibbon(g, pal, isWind) {
    const ns = this.scarf;
    g.save();
    const p = new Path2D();
    p.moveTo(ns[0].x, ns[0].y - 4);
    for (let i = 1; i < ns.length; i++) p.lineTo(ns[i].x, ns[i].y - (4 + i * 0.6));
    p.lineTo(ns[ns.length - 1].x + 5, ns[ns.length - 1].y);
    for (let i = ns.length - 1; i >= 0; i--) p.lineTo(ns[i].x, ns[i].y + (4 + i * 0.6));
    p.closePath();
    g.fillStyle = isWind ? '#5ef2e6' : pal.acc;
    g.fill(p);
    g.strokeStyle = pal.line;
    g.lineWidth = 2.3;
    g.stroke(p);
    g.restore();
  }

  _drawRod(g, rodGear, bend, phase, feverActive, pal) {
    const setDef = rodGear ? SET_MAP[rodGear.setId] : null;
    const rodCol = setDef ? setDef.rodColor : '#8c5a36';
    const glowCol = setDef ? setDef.lineStyle.glow : '#ff5fa8';
    const ang = this.rodAngle.x;

    // Anchor at right paw
    const hx = 14;
    const hy = -18;
    const len = 84;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);

    // Mid control point and flexed tip (bends gracefully downward/right when fish pulls!)
    const bendAmt = clamp(bend, 0, 1.35) * 34;
    const midX = hx + dx * len * 0.56;
    const midY = hy + dy * len * 0.56 - bendAmt * 0.22;
    const tipX = hx + dx * len + bendAmt * 0.45;
    const tipY = hy + dy * len + bendAmt * 0.85;

    g.save();
    // Optional aura glow for high-tier / fever rod (preserves outer ghostAlpha!)
    if (feverActive || (setDef && setDef.tier >= 3)) {
      g.save();
      g.strokeStyle = glowCol;
      g.lineWidth = 8.5;
      g.globalAlpha *= 0.35;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(hx, hy);
      g.quadraticCurveTo(midX, midY, tipX, tipY);
      g.stroke();
      g.restore();
    }

    // Thick ink outline
    g.strokeStyle = pal.line;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(hx, hy);
    g.quadraticCurveTo(midX, midY, tipX, tipY);
    g.stroke();

    // Inner rod shaft
    g.strokeStyle = rodCol;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(hx, hy);
    g.quadraticCurveTo(midX, midY, tipX, tipY);
    g.stroke();

    // Handle grip
    g.strokeStyle = pal.acc;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(hx - dx * 6, hy - dy * 6);
    g.lineTo(hx + dx * 12, hy + dy * 12);
    g.stroke();

    // Tip sparkle jewel
    g.fillStyle = glowCol;
    g.strokeStyle = pal.line;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(tipX, tipY, phase === 'biting' ? 4.2 : 3.0, 0, TAU);
    g.fill();
    g.stroke();
    g.restore();

    return { x: tipX, y: tipY };
  }

  _drawNeko(g, pal, phase, feverActive, hasHat = false) {
    const wag = Math.sin(this.t * (feverActive ? 14 : 4.6)) * 0.32;
    // 1. Expressive Wagging Tail (authentic Sakuga pet.js contour + dipped tip)
    g.save();
    g.translate(-14.5, -10.5);
    g.rotate(-0.36 + wag);
    const tailP = () => {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-13, -4, -22, -22, -11, -31);
    };
    tailP();
    g.strokeStyle = pal.line;
    g.lineWidth = 10.6;
    g.lineCap = 'round';
    g.stroke();
    tailP();
    g.strokeStyle = pal.body;
    g.lineWidth = 5.4;
    g.stroke();
    g.fillStyle = pal.pri;
    g.beginPath();
    g.arc(-11, -31, 3.3, 0, TAU);
    g.fill();
    g.strokeStyle = pal.line;
    g.lineWidth = 2.0;
    g.stroke();
    g.restore();

    // 2. Chibi Torso
    const kp = getKomaPaths();
    const bodyP = kp ? kp.body : (() => {
      const p = new Path2D();
      p.moveTo(-14, -24); p.bezierCurveTo(-20, -17, -20, -4, -10, -3);
      p.lineTo(10, -3); p.bezierCurveTo(20, -4, 20, -17, 14, -24); p.closePath();
      return p;
    })();
    g.fillStyle = pal.body;
    g.fill(bodyP);
    g.save();
    g.clip(bodyP);
    g.fillStyle = pal.shade;
    g.beginPath(); g.ellipse(8, -8, 17, 13, -0.2, 0, TAU); g.fill();
    g.fillStyle = pal.body;
    g.beginPath(); g.ellipse(-3, -15, 16, 12, 0, 0, TAU); g.fill();
    g.restore();
    g.strokeStyle = pal.line;
    g.lineWidth = 2.8;
    g.stroke(bodyP);

    // 3. Cute Feet
    for (const fx of [-9, 9]) {
      g.beginPath();
      g.ellipse(fx, -3, 6.2, 4.2, 0, 0, TAU);
      g.fillStyle = pal.body; g.fill();
      g.strokeStyle = pal.line; g.lineWidth = 2.5; g.stroke();
    }

    // 4. Paws
    for (const [px, py, rot] of [[-16, -14, -0.35], [15, -17, 0.2]]) {
      g.save();
      g.translate(px, py);
      g.rotate(rot);
      g.beginPath();
      g.ellipse(0, 0, 5.2, 4.2, 0, 0, TAU);
      g.fillStyle = pal.body; g.fill();
      g.strokeStyle = pal.line; g.lineWidth = 2.4; g.stroke();
      g.restore();
    }

    // 5. Spring Cat Ears (drawn high & slightly splayed when wearing a hat so ears stay adorable & visible!)
    this._drawEar(g, pal, -1, this.earL.x, hasHat ? 0.9 : 0);
    this._drawEar(g, pal, 1, this.earR.x, hasHat ? 0.9 : 0);

    // 6. Mochi-Cheek Cat Head
    const headP = kp ? kp.head : (() => {
      const p = new Path2D();
      p.moveTo(0, -61);
      p.bezierCurveTo(16, -61, 25.5, -51, 25.5, -39);
      p.bezierCurveTo(25.5, -27, 17, -21, 0, -21);
      p.bezierCurveTo(-17, -21, -25.5, -27, -25.5, -39);
      p.bezierCurveTo(-25.5, -51, -16, -61, 0, -61);
      p.closePath();
      return p;
    })();
    g.fillStyle = pal.body;
    g.fill(headP);

    g.save();
    g.clip(headP);
    g.fillStyle = pal.shade;
    g.beginPath(); g.ellipse(10, -28, 25, 19, -0.25, 0, TAU); g.fill();
    g.fillStyle = pal.body;
    g.beginPath(); g.ellipse(-4.5, -42.5, 25.5, 20.5, -0.1, 0, TAU); g.fill();
    // Signature Sakuga periwinkle forehead stripes
    g.fillStyle = pal.pri;
    const lx = this.lookX.x * 3.5;
    for (const [ox, h] of [[-4.8, 7.5], [0, 9.5], [4.8, 7.5]]) {
      g.beginPath();
      g.roundRect(lx * 0.6 + ox - 1.7, -62.5, 3.4, h, 2);
      g.fill();
    }
    g.restore();

    g.strokeStyle = pal.line;
    g.lineWidth = 3.0;
    g.stroke(headP);

    // 7. Expressive Face
    this._drawNekoFace(g, pal, phase, feverActive);

    // 8. Pink Scarf Collar + Swinging Bell
    this._drawCollar(g, pal);
  }

  _drawEar(g, pal, side, rot, splay = 0) {
    g.save();
    g.translate(side * (14.5 + splay * 2.2), -53);
    g.rotate(side * (0.24 + splay * 0.14) + rot * 0.12);

    const kp = getKomaPaths();
    const earP = kp ? kp.earOut[side] : (() => {
      const p = new Path2D();
      p.moveTo(-side * 7.5, 2);
      p.quadraticCurveTo(side * 2, -16, side * 7.5, -21);
      p.quadraticCurveTo(side * 12.8, -8, side * 9, 7);
      p.closePath();
      return p;
    })();
    g.fillStyle = pal.body;
    g.fill(earP);

    const inP = kp ? kp.earIn[side] : (() => {
      const p = new Path2D();
      p.moveTo(-side * 2.5, 1);
      p.quadraticCurveTo(side * 2.8, -10.5, side * 5.6, -14.2);
      p.quadraticCurveTo(side * 8.4, -5.5, side * 5.5, 4);
      p.closePath();
      return p;
    })();
    g.fillStyle = pal.acc;
    g.fill(inP);

    g.strokeStyle = pal.line;
    g.lineWidth = 2.9;
    g.lineJoin = 'round';
    g.stroke(earP);
    g.restore();
  }

  _drawNekoFace(g, pal, phase, feverActive) {
    const fx = clamp(this.lookX.x * 4.2, -4.5, 4.8);
    const fy = clamp(this.lookY.x * 2.2, -2.5, 2.5);
    const effectiveMood = feverActive ? 'starry' : (phase === 'biting' ? 'shocked' : this.mood);

    g.save();
    g.translate(fx, fy);

    // Rosy cheek blush
    g.fillStyle = 'rgba(255, 95, 168, 0.36)';
    g.beginPath();
    g.ellipse(-14.5, -32.6, 4.4, 2.4, 0.1, 0, TAU);
    g.ellipse(14.5, -32.6, 4.4, 2.4, -0.1, 0, TAU);
    g.fill();

    // Crisp short manga whiskers on cheeks (from pet.js!)
    g.strokeStyle = pal.line;
    g.lineWidth = 1.75;
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 20.5, -35.5);
      g.lineTo(side * 26.5, -36.5);
      g.moveTo(side * 20.5, -31.8);
      g.lineTo(side * 26.0, -30.8);
      g.stroke();
    }

    const eyeY = -39.5;
    for (const side of [-1, 1]) {
      const ex = side * 9.8;
      if (effectiveMood === 'happy') {
        g.strokeStyle = pal.line; g.lineWidth = 2.8; g.lineCap = 'round';
        g.beginPath();
        g.arc(ex, eyeY + 1.5, 4.6, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
      } else if (effectiveMood === 'starry') {
        g.fillStyle = pal.line;
        g.beginPath(); g.ellipse(ex, eyeY, 4.8, 5.8, 0, 0, TAU); g.fill();
        this._drawStar(g, ex, eyeY - 0.5, 4.2, '#ffd84d');
      } else if (effectiveMood === 'shocked') {
        g.fillStyle = pal.body;
        g.beginPath(); g.ellipse(ex, eyeY, 5.2, 6.0, 0, 0, TAU); g.fill();
        g.strokeStyle = pal.line; g.lineWidth = 2.4; g.stroke();
        g.fillStyle = pal.line;
        g.beginPath(); g.arc(ex + 1, eyeY, 2.0, 0, TAU); g.fill();
      } else if (this.blinking) {
        g.strokeStyle = pal.line; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(ex - 4, eyeY); g.lineTo(ex + 4, eyeY); g.stroke();
      } else {
        g.fillStyle = pal.line;
        g.beginPath(); g.ellipse(ex, eyeY, 4.3, 5.6, 0, 0, TAU); g.fill();
        g.fillStyle = pal.pri;
        g.beginPath(); g.ellipse(ex, eyeY + 2.2, 2.6, 1.6, 0, 0, TAU); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(ex - 1.2, eyeY - 2.0, 1.8, 0, TAU); g.fill();
        g.beginPath(); g.arc(ex + 1.4, eyeY + 1.4, 0.85, 0, TAU); g.fill();
      }
    }

    // Nose & Mouth
    const my = -31.8;
    g.fillStyle = pal.acc;
    g.beginPath(); g.ellipse(0, my - 2.2, 1.8, 1.25, 0, 0, TAU); g.fill();
    g.strokeStyle = pal.line; g.lineWidth = 2.1; g.lineCap = 'round';
    if (effectiveMood === 'happy' || effectiveMood === 'starry') {
      g.beginPath();
      g.moveTo(-4.4, my); g.quadraticCurveTo(-2.2, my + 2.2, 0, my - 0.2);
      g.quadraticCurveTo(2.2, my + 2.2, 4.4, my); g.stroke();
      g.fillStyle = pal.acc;
      g.beginPath(); g.arc(0, my + 0.6, 3.3, 0, Math.PI); g.closePath(); g.fill(); g.stroke();
    } else if (effectiveMood === 'shocked') {
      g.fillStyle = pal.acc;
      g.beginPath(); g.ellipse(0, my + 1.8, 3.2, 3.6, 0, 0, TAU); g.fill(); g.stroke();
    } else {
      g.beginPath();
      g.moveTo(-4.6, my + 0.3); g.quadraticCurveTo(-2.3, my + 3.1, 0, my + 0.3);
      g.quadraticCurveTo(2.3, my + 3.1, 4.6, my + 0.3); g.stroke();
    }
    g.restore();
  }

  _drawMecha(g, pal, phase, feverActive, hasHat = false) {
    const kp = getKomaPaths();
    // 1. Lightning-Plug Mecha Tail
    g.save();
    g.translate(-15, -10);
    g.rotate(Math.sin(this.t * 5) * 0.25);
    g.strokeStyle = pal.line; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-12, -10); g.lineTo(-6, -18); g.lineTo(-18, -28); g.stroke();
    g.fillStyle = pal.acc;
    g.beginPath(); g.arc(-18, -28, 4.2, 0, TAU); g.fill(); g.stroke();
    g.restore();

    // 2. Armored Chassis Torso
    const torso = kp ? kp.torso : (() => {
      const p = new Path2D(); p.roundRect(-16, -24, 32, 21, [6, 6, 9, 9]); return p;
    })();
    g.fillStyle = pal.body; g.fill(torso);
    g.fillStyle = pal.pri;
    g.beginPath(); g.roundRect(-11, -18, 22, 11, 4); g.fill();
    g.strokeStyle = pal.line; g.lineWidth = 2.0; g.stroke();
    g.fillStyle = feverActive ? '#ffd84d' : pal.acc;
    g.beginPath(); g.moveTo(0, -15.5); g.lineTo(4.2, -9.8); g.lineTo(-4.2, -9.8); g.closePath(); g.fill();
    g.strokeStyle = pal.line; g.lineWidth = 2.8; g.stroke(torso);

    // 3. Booster Boots
    for (const bx of [-9, 9]) {
      g.beginPath(); g.roundRect(bx - 6.5, -7, 13, 8, [3, 3, 4, 4]);
      g.fillStyle = pal.pri; g.fill(); g.strokeStyle = pal.line; g.lineWidth = 2.4; g.stroke();
    }

    // 4. Arm Pods
    for (const [px, py] of [[-18, -14], [17, -17]]) {
      g.beginPath(); g.roundRect(px - 5, py - 4, 10, 8, 4);
      g.fillStyle = pal.body; g.fill(); g.strokeStyle = pal.line; g.lineWidth = 2.4; g.stroke();
    }

    // 5. Antenna (tucked neatly out of the way when wearing a hat!) & Chamfered Mecha Cat Ears
    if (!hasHat) {
      g.save();
      g.translate(0, -60);
      g.rotate(clamp(this.earL.x * 0.08, -0.35, 0.35));
      g.strokeStyle = pal.line; g.lineWidth = 2.8;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -13); g.stroke();
      g.fillStyle = feverActive ? '#ffd84d' : pal.acc;
      g.beginPath(); g.arc(0, -15.5, 4.1, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = pal.body;
      g.beginPath(); g.arc(-1.2, -16.7, 1.2, 0, TAU); g.fill();
      g.restore();
    }

    for (const side of [-1, 1]) {
      const earRot = side === -1 ? this.earL.x : this.earR.x;
      g.save();
      g.translate(side * 16.5, -53);
      g.rotate(side * 0.28 + earRot * 0.12);
      const me = kp ? kp.mechaEar[side] : (() => {
        const p = new Path2D();
        p.moveTo(-side * 7.5, 4); p.lineTo(side * 6.5, -19); p.lineTo(side * 10, 6); p.closePath();
        return p;
      })();
      g.fillStyle = pal.pri; g.fill(me);
      g.fillStyle = pal.acc;
      g.beginPath();
      g.moveTo(-side * 2.2, 2.5);
      g.lineTo(side * 4.8, -11.5);
      g.lineTo(side * 6.4, 4);
      g.closePath();
      g.fill();
      g.strokeStyle = pal.line; g.lineWidth = 2.8; g.lineJoin = 'round'; g.stroke(me);
      g.restore();
    }

    // 6. Rounded-Cube Helmet + periwinkle forehead V-crest
    const helm = kp ? kp.helm : (() => {
      const p = new Path2D(); p.roundRect(-26, -60, 52, 39, [16, 16, 14, 14]); return p;
    })();
    g.fillStyle = pal.body; g.fill(helm);
    g.save();
    g.clip(helm);
    g.fillStyle = pal.shade;
    g.fillRect(15, -62, 16, 44);
    g.fillRect(-28, -28, 56, 10);
    g.fillStyle = pal.pri;
    g.beginPath();
    g.moveTo(-7, -61); g.lineTo(7, -61); g.lineTo(3.5, -53.5); g.lineTo(-3.5, -53.5);
    g.closePath(); g.fill();
    g.strokeStyle = pal.line; g.lineWidth = 2.0; g.stroke();
    g.restore();
    g.strokeStyle = pal.line; g.lineWidth = 3.0; g.stroke(helm);

    // 7. Panoramic LED Visor
    g.fillStyle = '#1d1a4a';
    g.beginPath(); g.roundRect(-20, -49, 40, 21, 9); g.fill();
    const ledCol = feverActive ? '#ffd84d' : phase === 'biting' ? '#ff5fa8' : '#42f5ff';
    g.fillStyle = ledCol;
    g.strokeStyle = ledCol;
    g.lineWidth = 2.8;
    const fx = clamp(this.lookX.x * 3.5, -3.5, 3.5);
    for (const side of [-1, 1]) {
      const ex = side * 9 + fx;
      if (this.mood === 'happy' || feverActive) {
        g.beginPath(); g.arc(ex, -38, 4.4, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      } else {
        g.beginPath(); g.roundRect(ex - 3.6, -43, 7.2, 9.5, 3.2); g.fill();
      }
    }

    // 8. Tokusatsu Collar
    this._drawCollar(g, pal);
  }

  _drawCollar(g, pal) {
    const kp = getKomaPaths();
    const colP = kp ? kp.collar : (() => {
      const p = new Path2D();
      p.moveTo(-15.5, -24.5);
      p.quadraticCurveTo(0, -18.5, 15.5, -24.5);
      p.quadraticCurveTo(17.5, -20.5, 14.5, -17.5);
      p.quadraticCurveTo(0, -12.5, -14.5, -17.5);
      p.quadraticCurveTo(-17.5, -20.5, -15.5, -24.5);
      p.closePath();
      return p;
    })();
    g.fillStyle = pal.acc; g.fill(colP);
    g.strokeStyle = pal.line; g.lineWidth = 2.4; g.stroke(colP);

    g.save();
    g.translate(2.5, -16.5);
    g.rotate(this.bell.x * 0.08);
    g.beginPath(); g.arc(0, 3.8, 4.6, 0, TAU);
    g.fillStyle = pal === PAL ? PAL.amber : pal.acc; g.fill();
    g.strokeStyle = pal.line; g.lineWidth = 2.1; g.stroke();
    g.restore();
  }

  _drawStar(g, x, y, r, col) {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rr = i % 2 === 0 ? r : r * 0.4;
      g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  }
}
