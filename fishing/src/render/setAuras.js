// Compact Cel-Shaded Set Ambient Auras Drawn Around Koma on the Dock
// Gives EVERY ONE of the 12 sets unmistakable visual presence right on Koma (at 2pc / 4pc / 7pc!)
// Uses crisp anime ink & flat tones so it complements (never obscures) Koma and the equipped hat.

import { INK, TAU } from './vfxEngine.js';

export function drawSetAuraOnKoma(g, setId, tierCount, dockX, dockY, sc, t) {
  if (!setId || tierCount < 2) return;
  const intensity = tierCount >= 7 ? 1.0 : tierCount >= 4 ? 0.72 : 0.48;
  const cx = dockX;
  const cy = dockY - 34 * sc;

  g.save();
  g.translate(cx, cy);
  g.scale(sc, sc);

  switch (setId) {
    case 'set01_bamboo': {
      // Orbiting crisp emerald bamboo leaves + pink sakura slash flecks at 7pc!
      const n = tierCount >= 7 ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const a = t * 1.6 + (i / n) * TAU;
        const lx = Math.cos(a) * 34;
        const ly = Math.sin(a) * 14 + Math.cos(t * 2.5 + i) * 5 + 6;
        g.save();
        g.translate(lx, ly);
        g.rotate(a + 0.6);
        g.fillStyle = (tierCount >= 7 && i % 2 === 1) ? '#ff8ec6' : '#2bb673';
        g.strokeStyle = INK;
        g.lineWidth = 1.3;
        g.beginPath(); g.ellipse(0, 0, 7, 2.6, 0, 0, TAU); g.fill(); g.stroke();
        g.restore();
      }
      break;
    }
    case 'set02_koi': {
      // Warm vermilion/gold lucky shrine ring + floating gold flakes
      g.strokeStyle = '#f2a429';
      g.globalAlpha = 0.55 * intensity;
      g.lineWidth = 2.2;
      g.setLineDash([7, 5]);
      g.beginPath(); g.ellipse(0, 28, 30, 9, 0, t * 1.2, t * 1.2 + TAU); g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
      for (let i = 0; i < (tierCount >= 4 ? 4 : 2); i++) {
        const ph = (t * 0.65 + i * 0.25) % 1;
        g.fillStyle = i % 2 === 0 ? '#ffd84d' : '#ff6b5a';
        g.beginPath();
        g.arc(Math.sin(t * 2 + i * 2) * 28, 22 - ph * 52, 2.6 * (1 - ph * 0.5), 0, TAU);
        g.fill();
      }
      break;
    }
    case 'set03_pirate': {
      // Brass compass ring ticks + warm ember sparks behind Koma
      g.strokeStyle = '#d49a47';
      g.globalAlpha = 0.52 * intensity;
      g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(0, 28, 32, 9.5, 0, 0, TAU); g.stroke();
      g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const a = t * 1.1 + (i / 4) * TAU;
        g.fillStyle = '#ffe0a3';
        g.strokeStyle = INK;
        g.lineWidth = 1.1;
        g.beginPath(); g.arc(Math.cos(a) * 32, 28 + Math.sin(a) * 9.5, 2.8, 0, TAU); g.fill(); g.stroke();
      }
      break;
    }
    case 'set04_volt': {
      // Crackling blue/gold Tesla micro-arcs around shoulders
      const count = tierCount >= 7 ? 4 : 2;
      for (let i = 0; i < count; i++) {
        const a = t * 6.5 + (i / count) * TAU;
        const r = 30;
        const x0 = Math.cos(a) * r;
        const y0 = Math.sin(a) * r * 0.65;
        const x1 = Math.cos(a + 0.55) * (r + 5);
        const y1 = Math.sin(a + 0.55) * (r + 5) * 0.65;
        g.strokeStyle = i % 2 === 0 ? '#42dcff' : '#ffd84d';
        g.lineWidth = 2.0;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo((x0 + x1) * 0.5 + Math.sin(t * 48 + i) * 5, (y0 + y1) * 0.5 + Math.cos(t * 44 + i) * 5);
        g.lineTo(x1, y1);
        g.stroke();
      }
      break;
    }
    case 'set05_sub': {
      // Pulsing emerald depth sonar ping expanding from feet
      const p = (t * 0.72) % 1;
      g.strokeStyle = '#42f2d0';
      g.globalAlpha = (1 - p) * 0.65 * intensity;
      g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(0, 30, 18 + p * 34, 6 + p * 10, 0, 0, TAU); g.stroke();
      break;
    }
    case 'set06_ghost': {
      // Drifting cyan soul-wisps orbiting gently around Koma
      const n = tierCount >= 7 ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const a = t * 1.9 + (i / n) * TAU;
        const wx = Math.cos(a) * 36;
        const wy = Math.sin(a) * 14 - 4 + Math.sin(t * 4 + i) * 6;
        g.fillStyle = '#7ef9ff';
        g.strokeStyle = '#2a5a9e';
        g.lineWidth = 1.4;
        g.beginPath();
        g.arc(wx, wy, 4.4, 0, TAU);
        g.fill(); g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(wx - 1.2, wy - 1.2, 1.5, 0, TAU); g.fill();
      }
      break;
    }
    case 'set07_cyber': {
      // Crisp rotating neon HUD corner brackets framing Koma
      const r = 34 + Math.sin(t * 6) * 2;
      g.strokeStyle = '#ff42a1';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-r, -16); g.lineTo(-r, -24); g.lineTo(-r + 8, -24);
      g.moveTo(r, 16); g.lineTo(r, 24); g.lineTo(r - 8, 24);
      g.stroke();
      g.strokeStyle = '#40f5ff';
      g.beginPath();
      g.moveTo(r, -16); g.lineTo(r, -24); g.lineTo(r - 8, -24);
      g.moveTo(-r, 16); g.lineTo(-r, 24); g.lineTo(-r + 8, 24);
      g.stroke();
      break;
    }
    case 'set08_wind': {
      // Swirling aqua wind ribbons lifting upward
      g.strokeStyle = '#8af7ef';
      g.lineWidth = 2.3;
      g.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const a = t * 4.2 + i * Math.PI;
        g.beginPath();
        g.ellipse(0, 14 - i * 16, 32, 9, -0.1, a, a + 1.9);
        g.stroke();
      }
      break;
    }
    case 'set09_singularity': {
      // Tilted glowing orange/violet planetary accretion ring around Koma!
      g.save();
      g.rotate(-0.22);
      g.strokeStyle = '#ff9d42';
      g.globalAlpha = 0.72 * intensity;
      g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(0, 4, 38, 11, 0, t * 1.4, t * 1.4 + Math.PI * 1.45); g.stroke();
      g.strokeStyle = '#b78cff';
      g.beginPath(); g.ellipse(0, 4, 34, 9.5, 0, t * 1.4 + Math.PI, t * 1.4 + Math.PI * 2.2); g.stroke();
      g.restore();
      break;
    }
    case 'set10_quantum': {
      // Dual cyan/magenta probability wave rings oscillating out of phase
      const p = Math.sin(t * 4.2) * 5;
      g.strokeStyle = '#00e5ff';
      g.globalAlpha = 0.65 * intensity;
      g.lineWidth = 2.0;
      g.beginPath(); g.ellipse(p, 28, 29, 9, 0.14, 0, TAU); g.stroke();
      g.strokeStyle = '#ff5fa8';
      g.beginPath(); g.ellipse(-p, 28, 29, 9, -0.14, 0, TAU); g.stroke();
      break;
    }
    case 'set11_eldritch': {
      // Arcane violet sigil ring with tiny watching golden eye behind head
      g.strokeStyle = '#b53dff';
      g.globalAlpha = 0.68 * intensity;
      g.lineWidth = 2.4;
      g.setLineDash([6, 5]);
      g.beginPath(); g.arc(0, -2, 34, t * 0.9, t * 0.9 + TAU); g.stroke();
      g.setLineDash([]);
      if (tierCount >= 4) {
        const ey = -48 + Math.sin(t * 2.5) * 3;
        g.globalAlpha = 0.9;
        g.fillStyle = '#ffd84d'; g.strokeStyle = INK; g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(0, ey, 9, 5, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = INK;
        g.beginPath(); g.ellipse(0, ey, 2.2, 4.2, 0, 0, TAU); g.fill();
      }
      break;
    }
    case 'set12_sakuga': {
      // Animator's signature red/cyan keyframe halo stars + corner ticks!
      g.strokeStyle = '#ff3377';
      g.lineWidth = 2.2;
      for (let i = 0; i < (tierCount >= 7 ? 4 : 2); i++) {
        const a = t * 2.4 + (i / (tierCount >= 7 ? 4 : 2)) * TAU;
        const sx = Math.cos(a) * 36;
        const sy = Math.sin(a) * 20;
        const sr = 4.6 + Math.sin(t * 8 + i) * 1.2;
        g.fillStyle = i % 2 === 0 ? '#ff3377' : '#00c8ff';
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(sx, sy - sr * 1.4); g.lineTo(sx + sr * 0.45, sy - sr * 0.4);
        g.lineTo(sx + sr * 1.4, sy); g.lineTo(sx + sr * 0.45, sy + sr * 0.4);
        g.lineTo(sx, sy + sr * 1.4); g.lineTo(sx - sr * 0.45, sy + sr * 0.4);
        g.lineTo(sx - sr * 1.4, sy); g.lineTo(sx - sr * 0.45, sy - sr * 0.4);
        g.closePath();
        g.fill(); g.stroke();
      }
      break;
    }
    default:
      break;
  }
  g.restore();
}
