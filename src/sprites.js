/**
 * 2D Contra Arcade Sprite & Parallax DATM Warzone Renderer
 * Renders crisp retro-modern 2D fighters (Naruto, Itachi, Zyrethia, Dr. Doom),
 * Red Falcon / DATM enemy units, winged weapon capsules, Mecha-DATM Boss,
 * multi-layer parallax DATM Gate backdrop, and bridge/platform architecture.
 */

export const HERO_PALETTES = {
  naruto: {
    id: 'naruto',
    name: 'Naruto',
    fullName: 'Naruto Uzumaki',
    skin: '#f6c29b',
    hair: '#facc15',
    primary: '#f97316',
    secondary: '#1e293b',
    accent: '#38bdf8',
    headband: '#2563eb',
    gun: '#94a3b8',
    aura: '#38bdf8',
    cape: '#2563eb',
    visor: null,
  },
  itachi: {
    id: 'itachi',
    name: 'Itachi',
    fullName: 'Itachi Uchiha',
    skin: '#f1c6b1',
    hair: '#0f172a',
    primary: '#111827',
    secondary: '#dc2626',
    accent: '#ef4444',
    headband: '#334155',
    gun: '#cbd5e1',
    aura: '#e11d48',
    cape: '#090d16',
    visor: '#ef4444',
  },
  zyrethia: {
    id: 'zyrethia',
    name: 'Zyrethia',
    fullName: 'Zyrethia',
    skin: '#f3d8cf',
    hair: '#e2e8f0',
    primary: '#18181b',
    secondary: '#a855f7',
    accent: '#d946ef',
    headband: '#7e22ce',
    gun: '#a855f7',
    aura: '#c084fc',
    cape: '#4c1d95',
    visor: '#c084fc',
  },
  doom: {
    id: 'doom',
    name: 'Dr. Doom',
    fullName: 'Victor Von Doom',
    skin: '#94a3b8',
    hair: '#166534',
    primary: '#475569',
    secondary: '#15803d',
    accent: '#22c55e',
    headband: '#166534',
    gun: '#22c55e',
    aura: '#22c55e',
    cape: '#14532d',
    visor: '#4ade80',
  },
};

export const WEAPON_META = {
  N: { code: 'N', name: 'PULSE RIFLE', color: '#fde047', glow: '#f59e0b' },
  S: { code: 'S', name: 'SPREAD GUN', color: '#fb7185', glow: '#e11d48' },
  L: { code: 'L', name: 'LASER BEAM', color: '#38bdf8', glow: '#0284c7' },
  M: { code: 'M', name: 'HEAVY MG', color: '#fb923c', glow: '#ea580c' },
  F: { code: 'F', name: 'FLAME SPIRAL', color: '#f97316', glow: '#ef4444' },
  R: { code: 'R', name: 'RAPID FIRE', color: '#facc15', glow: '#eab308' },
  B: { code: 'B', name: 'BARRIER SHIELD', color: '#a855f7', glow: '#c084fc' },
};

// Offscreen tiled stone/checkered/palm patterns built once at startup
let cachedPatterns = null;

function ensurePatterns(ctx) {
  if (cachedPatterns) return cachedPatterns;

  // Checkered DATM stone mat tile
  const chk = document.createElement('canvas');
  chk.width = 32;
  chk.height = 16;
  const cCtx = chk.getContext('2d');
  cCtx.fillStyle = '#e5ddd0';
  cCtx.fillRect(0, 0, 16, 16);
  cCtx.fillStyle = '#8b4a42';
  cCtx.fillRect(16, 0, 16, 16);
  cCtx.fillStyle = 'rgba(0,0,0,0.16)';
  cCtx.fillRect(0, 12, 32, 4);

  // Grated metal catwalk platform pattern
  const cat = document.createElement('canvas');
  cat.width = 24;
  cat.height = 14;
  const gCtx = cat.getContext('2d');
  gCtx.fillStyle = '#1e293b';
  gCtx.fillRect(0, 0, 24, 14);
  gCtx.fillStyle = '#64748b';
  gCtx.fillRect(0, 0, 24, 3);
  gCtx.fillStyle = '#334155';
  gCtx.fillRect(4, 5, 6, 6);
  gCtx.fillRect(16, 5, 6, 6);

  // Fortress metallic wall plate
  const steel = document.createElement('canvas');
  steel.width = 48;
  steel.height = 48;
  const sCtx = steel.getContext('2d');
  sCtx.fillStyle = '#1f2937';
  sCtx.fillRect(0, 0, 48, 48);
  sCtx.strokeStyle = '#334155';
  sCtx.lineWidth = 2;
  sCtx.strokeRect(2, 2, 44, 44);
  sCtx.fillStyle = '#475569';
  for (const [rx, ry] of [[6, 6], [40, 6], [6, 40], [40, 40]]) {
    sCtx.fillRect(rx, ry, 3, 3);
  }

      // Dark subterranean earth rock pattern
  const earth = document.createElement('canvas');
  earth.width = 48;
  earth.height = 48;
  const eCtx = earth.getContext('2d');
  eCtx.fillStyle = '#332018';
  eCtx.fillRect(0, 0, 48, 48);
  eCtx.fillStyle = '#4a3022';
  eCtx.fillRect(4, 4, 18, 12);
  eCtx.fillRect(26, 20, 18, 14);
  eCtx.fillRect(6, 28, 16, 14);
  eCtx.fillStyle = '#241510';
  eCtx.fillRect(24, 4, 18, 10);

  cachedPatterns = {
    checker: ctx.createPattern(chk, 'repeat'),
    catwalk: ctx.createPattern(cat, 'repeat'),
    steel: ctx.createPattern(steel, 'repeat'),
    earth: ctx.createPattern(earth, 'repeat'),
  };
  return cachedPatterns;
}

export function drawContraBackdrop(ctx, camX, vw, vh, simTime, retroCrt = false) {
  // 1. Sky gradient (Contra twilight sunset vs Retro 8-bit dark indigo)
  const sky = ctx.createLinearGradient(0, 0, 0, vh * 0.78);
  if (retroCrt) {
    sky.addColorStop(0, '#040312');
    sky.addColorStop(0.55, '#190a32');
    sky.addColorStop(1, '#581c2b');
  } else {
    sky.addColorStop(0, '#0b1e3b');
    sky.addColorStop(0.45, '#1d4d82');
    sky.addColorStop(0.82, '#e27d4a');
    sky.addColorStop(1, '#fbbf24');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, vw, vh);

  // Setting / battle moon or solar disc
  const sunX = vw * 0.72 - camX * 0.03;
  const sunY = vh * 0.24;
  ctx.save();
  ctx.fillStyle = retroCrt ? 'rgba(244, 63, 94, 0.35)' : 'rgba(253, 224, 71, 0.24)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = retroCrt ? '#e11d48' : '#fef08a';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Parallax Distant Mountains (0.14x speed)
  const mShift = -(camX * 0.14) % 360;
  ctx.fillStyle = retroCrt ? '#110b29' : '#132a4a';
  ctx.beginPath();
  ctx.moveTo(0, vh);
  for (let x = mShift - 360; x < vw + 360; x += 180) {
    ctx.lineTo(x, vh * 0.62);
    ctx.lineTo(x + 90, vh * 0.42);
    ctx.lineTo(x + 180, vh * 0.64);
  }
  ctx.lineTo(vw + 360, vh);
  ctx.closePath();
  ctx.fill();

  // 3. Parallax Mid-distance Jungle Palms & Perimeter Watchtowers (0.35x speed)
  const tShift = -(camX * 0.35) % 240;
  for (let x = tShift - 240; x < vw + 260; x += 240) {
    const baseY = vh * 0.75;
    const sway = Math.sin(simTime * 2.1 + x * 0.02) * 5;
    // Trunk
    ctx.fillStyle = retroCrt ? '#172554' : '#1e3a2f';
    ctx.fillRect(x + 34, baseY - 140, 12, 145);
    // Fronds
    ctx.fillStyle = retroCrt ? '#065f46' : '#166534';
    for (let f = -2; f <= 2; f++) {
      ctx.beginPath();
      ctx.ellipse(
        x + 40 + f * 22 + sway,
        baseY - 140 + Math.abs(f) * 8,
        28,
        7,
        f * 0.28,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Far silhouette watchtower every other repeat
    if (((Math.round((x - tShift) / 240) + 100) % 2) === 0) {
      ctx.fillStyle = retroCrt ? '#0f172a' : '#1e293b';
      ctx.fillRect(x + 145, baseY - 175, 42, 180);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x + 140, baseY - 183, 52, 12);
      // Window blink
      ctx.fillStyle = Math.sin(simTime * 4 + x) > 0 ? '#facc15' : '#ea580c';
      ctx.fillRect(x + 158, baseY - 166, 16, 8);
    }
  }

  // Animated water river glint at bottom abyss
  const waterY = vh - 54;
  ctx.fillStyle = retroCrt ? '#091538' : '#0c4a6e';
  ctx.fillRect(0, waterY, vw, 54);
  ctx.fillStyle = retroCrt ? 'rgba(56, 189, 248, 0.32)' : 'rgba(125, 211, 252, 0.4)';
  const wOff = -(camX * 0.65 + simTime * 42) % 64;
  for (let wx = wOff - 64; wx < vw + 64; wx += 64) {
    ctx.fillRect(wx, waterY + 10, 34, 4);
    ctx.fillRect(wx + 24, waterY + 26, 28, 3);
  }
}

export function drawWorldStructures(ctx, structures, camX, vw, vh, simTime, retroCrt = false) {
  const pat = ensurePatterns(ctx);

  // Draw iconic DATM Gate Landmarks placed in the world
  for (const lm of structures.landmarks || []) {
    const sx = lm.x - camX;
    if (sx + lm.w < -120 || sx > vw + 120) continue;

    if (lm.kind === 'datm_gate') {
      const gy = lm.y;
      // Steel blue pillars & overhead beam
      ctx.fillStyle = retroCrt ? '#1d4ed8' : '#1e40af';
      ctx.fillRect(sx, gy - 255, 28, 255);
      ctx.fillRect(sx + lm.w - 28, gy - 255, 28, 255);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx + 28, gy - 235, lm.w - 56, 235);

      // Brown/white facade wings on left and right of gate
      ctx.fillStyle = '#4a2b25';
      ctx.fillRect(sx - 135, gy - 175, 135, 175);
      ctx.fillRect(sx + lm.w, gy - 175, 135, 175);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(sx - 135, gy - 140, 135, 8);
      ctx.fillRect(sx + lm.w, gy - 140, 135, 8);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(sx - 135, gy - 26, 135, 26);
      ctx.fillRect(sx + lm.w, gy - 26, 135, 26);

      // Red awning scallops + yellow overhead DATM canopy
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(sx + 16, gy - 220, lm.w - 32, 30);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(sx - 8, gy - 244, lm.w + 16, 24);

      // Open iron gates inside doorway
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.strokeRect(sx + 34, gy - 145, 58, 145);
      ctx.strokeRect(sx + lm.w - 92, gy - 145, 58, 145);
      for (let b = 12; b < 56; b += 11) {
        ctx.beginPath();
        ctx.moveTo(sx + 34 + b, gy - 145);
        ctx.lineTo(sx + 34 + b, gy);
        ctx.moveTo(sx + lm.w - 92 + b, gy - 145);
        ctx.lineTo(sx + lm.w - 92 + b, gy);
        ctx.stroke();
      }

      // Giant D A T M steel letters on top beam
      ctx.save();
      ctx.font = '900 44px "Segoe UI", Impact, sans-serif';
      ctx.textAlign = 'center';
      const letters = [
        ['D', '#38bdf8', -84],
        ['A', '#38bdf8', -28],
        ['T', '#ef4444', 28],
        ['M', '#38bdf8', 84],
      ];
      for (const [ch, col, ox] of letters) {
        const lx = sx + lm.w * 0.5 + ox;
        ctx.fillStyle = '#090d16';
        ctx.fillText(ch, lx + 3, gy - 252);
        ctx.fillStyle = col;
        ctx.fillText(ch, lx, gy - 255);
      }
      ctx.restore();
    } else if (lm.kind === 'fortress_wall') {
      ctx.save();
      ctx.translate(sx, 0);
      ctx.fillStyle = pat.steel;
      ctx.fillRect(0, lm.y - 310, lm.w, 310);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(16, lm.y - 290, lm.w - 32, 26);
      ctx.fillStyle = '#ef4444';
      ctx.font = '900 14px monospace';
      ctx.fillText('DATM CYBER SECTOR — CORE', 28, lm.y - 272);
      ctx.restore();
    }
  }

  // Draw solid terrain blocks + destructible bridge + one-way catwalk platforms
  for (const p of structures.platforms || []) {
    if (p.destroyed) continue;
    const sx = p.x - camX;
    if (sx + p.w < -40 || sx > vw + 40) continue;

    ctx.save();
    if (p.kind === 'bridge') {
      // Contra exploding bridge plank
      ctx.fillStyle = '#78350f';
      ctx.fillRect(sx, p.y, p.w, p.h);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(sx, p.y, p.w, 4);
      ctx.fillStyle = '#451a03';
      for (let rx = 6; rx < p.w - 4; rx += 14) {
        ctx.fillRect(sx + rx, p.y + 5, 4, p.h - 6);
      }
      if (p.fuse > 0 && Math.floor(simTime * 20) % 2 === 0) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.fillRect(sx, p.y, p.w, p.h);
      }
    } else if (p.kind === 'oneway') {
      ctx.translate(sx, p.y);
      ctx.fillStyle = pat.catwalk;
      ctx.fillRect(0, 0, p.w, Math.min(p.h, 14));
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 0, p.w, 3);
      // Angled support trusses under catwalk ends
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 14);
      ctx.lineTo(14, 52);
      ctx.moveTo(p.w - 14, 14);
      ctx.lineTo(p.w - 14, 52);
      ctx.stroke();
    } else if (p.kind === 'checker') {
      ctx.translate(sx, p.y);
      ctx.fillStyle = pat.checker;
      ctx.fillRect(0, 0, p.w, 16);
      ctx.fillStyle = pat.earth;
      ctx.fillRect(0, 16, p.w, p.h - 16);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, p.w, 3);
    } else if (p.kind === 'wood') {
      ctx.translate(sx, p.y);
      ctx.fillStyle = pat.earth;
      ctx.fillRect(0, 10, p.w, Math.max(8, p.h - 10));
      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, 0, p.w, 14);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 0, p.w, 4);
    } else if (p.kind === 'grass') {
      ctx.translate(sx, p.y);
      ctx.fillStyle = pat.earth;
      ctx.fillRect(0, 10, p.w, Math.max(8, p.h - 10));
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 0, p.w, 13);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(0, 0, p.w, 4);
      // Grass blades rhythm
      ctx.fillStyle = '#22c55e';
      for (let gx = 8; gx < p.w - 8; gx += 26) {
        ctx.fillRect(gx, -3, 4, 4);
        ctx.fillRect(gx + 7, -2, 3, 3);
      }
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx, p.y, p.w, p.h);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(sx, p.y, p.w, 5);
    }
    ctx.restore();
  }

  // Draw decorative interactive arena props (cones & crates)
  for (const prop of structures.props || []) {
    if (prop.broken) continue;
    const sx = prop.x - camX;
    if (sx < -60 || sx > vw + 60) continue;
    if (prop.kind === 'cone') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(sx - 11, prop.y);
      ctx.lineTo(sx - 4, prop.y - 26);
      ctx.lineTo(sx + 4, prop.y - 26);
      ctx.lineTo(sx + 11, prop.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(sx - 6, prop.y - 16, 12, 5);
    } else {
      ctx.fillStyle = '#b45309';
      ctx.fillRect(sx - 16, prop.y - 32, 32, 32);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 15, prop.y - 31, 30, 30);
      ctx.beginPath();
      ctx.moveTo(sx - 14, prop.y - 30);
      ctx.lineTo(sx + 14, prop.y - 2);
      ctx.stroke();
    }
  }
}

export function drawHeroSprite(ctx, hero, camX, simTime, labelText = null) {
  const pal = HERO_PALETTES[hero.charId] || HERO_PALETTES.naruto;
  if (hero.invuln > 0 && Math.floor(simTime * 22) % 2 === 0 && !hero.shielded) {
    // Classic Contra invulnerability flicker
    ctx.globalAlpha = 0.35;
  }

  const sx = Math.round(hero.renderX - camX);
  const sy = Math.round(hero.renderY);
  const dir = hero.facing >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(sx, sy);

  // Subtle shadow disc underneath feet when grounded
  if (hero.onGround) {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 1, hero.prone ? 22 : 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Barrier Shield Aura (B powerup) or Shadow Overdrive glow
  if (hero.shielded || hero.overdriveTimer > 0) {
    const rad = hero.prone ? 26 : 30;
    const pulse = 0.6 + 0.35 * Math.sin(simTime * 14);
    ctx.strokeStyle = hero.overdriveTimer > 0 ? pal.aura : '#c084fc';
    ctx.lineWidth = 3;
    ctx.globalAlpha *= pulse;
    ctx.beginPath();
    ctx.arc(0, hero.prone ? -12 : -24, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Somersault Jump Ball Pose (Classic Contra mid-air tuck!)
  if (!hero.onGround && hero.spinJump) {
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(simTime * 16 * dir);
    ctx.fillStyle = pal.primary;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.secondary;
    ctx.fillRect(-12, -3, 24, 6);
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.arc(0, -9, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.headband;
    ctx.fillRect(-7, -11, 14, 4);
    // Spinning rifle silhouette
    ctx.fillStyle = pal.gun;
    ctx.fillRect(2, -2, 18, 5);
    ctx.restore();
    ctx.restore();
    ctx.globalAlpha = 1;
    drawHeroOverheadTag(ctx, sx, sy - 46, labelText, pal.aura);
    return;
  }

  // Prone / Crawling Pose (classic Contra dodge low & shoot)
  if (hero.prone && hero.onGround) {
    ctx.save();
    ctx.scale(dir, 1);

    // Legs & Boots stretched back
    ctx.fillStyle = pal.secondary;
    ctx.fillRect(-26, -11, 18, 7);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-29, -12, 6, 9);

    // Flowing scarf / cloak stretched behind
    ctx.fillStyle = pal.cape;
    const flap = Math.sin(simTime * 12) * 2;
    ctx.fillRect(-22, -16 + flap * 0.4, 15, 5);

    // Flat Torso
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-10, -15, 22, 10);

    // Head looking forward
    ctx.fillStyle = pal.skin;
    ctx.fillRect(10, -21, 11, 10);
    ctx.fillStyle = pal.hair;
    ctx.fillRect(9, -24, 12, 5);
    ctx.fillStyle = pal.headband;
    ctx.fillRect(9, -19, 12, 3);
    if (pal.visor) {
      ctx.fillStyle = pal.visor;
      ctx.fillRect(16, -17, 4, 3);
    }

    // Rifle resting forward low along ground
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(14, -12, 22, 5);
    ctx.fillStyle = pal.gun;
    ctx.fillRect(16, -11, 22, 3);
    if (hero.muzzleFlash > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(41, -10, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
    ctx.globalAlpha = 1;
    drawHeroOverheadTag(ctx, sx, sy - 30, labelText, pal.aura);
    return;
  }

  // Standing / Running / Aiming Pose
  ctx.save();
  ctx.scale(dir, 1);

  const moving = Math.abs(hero.vx) > 25 && hero.onGround;
  const stride = moving ? Math.sin(hero.animPhase * 12) : 0;
  const bob = moving ? Math.abs(Math.cos(hero.animPhase * 12)) * -2.5 : Math.sin(simTime * 5) * 1.2;

  // Flowing scarf / cloak / cape behind hero
  ctx.fillStyle = pal.cape;
  const capeWave = Math.sin(simTime * 11 + hero.x * 0.05) * (moving ? 6 : 2.5);
  ctx.beginPath();
  ctx.moveTo(-4, -36 + bob);
  ctx.lineTo(-19 - (moving ? 7 : 2), -24 + capeWave);
  ctx.lineTo(-15 - (moving ? 5 : 0), -11 + capeWave * 0.7);
  ctx.lineTo(-2, -16 + bob);
  ctx.closePath();
  ctx.fill();

  // Back & Front Legs (Contra dynamic run stride)
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.secondary;
  // Back leg
  ctx.beginPath();
  ctx.moveTo(-2, -20 + bob);
  ctx.lineTo(-4 - stride * 10, -10);
  ctx.lineTo(-6 - stride * 13, -2);
  ctx.stroke();
  // Front leg
  ctx.strokeStyle = pal.primary;
  ctx.beginPath();
  ctx.moveTo(2, -20 + bob);
  ctx.lineTo(3 + stride * 10, -10);
  ctx.lineTo(4 + stride * 13, -2);
  ctx.stroke();
  // Boots
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-10 - stride * 13, -4, 8, 4);
  ctx.fillRect(0 + stride * 13, -4, 8, 4);

  // Torso Jacket / Armor
  ctx.fillStyle = pal.primary;
  ctx.fillRect(-8, -38 + bob, 16, 19);
  ctx.fillStyle = pal.secondary;
  ctx.fillRect(-7, -27 + bob, 14, 7);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-3, -36 + bob, 6, 9);

  // Head + Character-specific silhouette
  const hx = -5;
  const hy = -51 + bob;
  ctx.fillStyle = pal.skin;
  ctx.fillRect(hx, hy, 12, 12);

  if (hero.charId === 'naruto') {
    // Spiky yellow hair + leaf headband
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.moveTo(hx - 2, hy + 2);
    ctx.lineTo(hx + 2, hy - 7);
    ctx.lineTo(hx + 6, hy - 3);
    ctx.lineTo(hx + 10, hy - 7);
    ctx.lineTo(hx + 13, hy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.headband;
    ctx.fillRect(hx - 1, hy + 1, 13, 3.5);
  } else if (hero.charId === 'itachi') {
    ctx.fillStyle = pal.hair;
    ctx.fillRect(hx - 2, hy - 4, 15, 6);
    ctx.fillRect(hx - 4, hy + 2, 4, 10);
    ctx.fillStyle = pal.headband;
    ctx.fillRect(hx - 1, hy + 1, 13, 3);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(hx + 7, hy + 5, 3, 2);
  } else if (hero.charId === 'zyrethia') {
    // Flowing silver hair & glowing katana hilt on shoulder
    ctx.fillStyle = pal.gun;
    ctx.fillRect(-10, -48 + bob, 3, 14);
    ctx.fillStyle = pal.hair;
    ctx.fillRect(hx - 3, hy - 4, 15, 7);
    ctx.fillRect(hx - 5, hy + 2, 5, 13);
    ctx.fillStyle = pal.visor;
    ctx.fillRect(hx + 6, hy + 4, 6, 3);
  } else {
    // Dr. Doom iron hood & green visor glow
    ctx.fillStyle = pal.cape;
    ctx.fillRect(hx - 3, hy - 5, 16, 17);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(hx + 1, hy + 1, 10, 10);
    ctx.fillStyle = pal.visor;
    ctx.fillRect(hx + 6, hy + 4, 4, 2.5);
  }

  // Aiming Arm & Heavy Contra Weapon rotated cleanly to 8-way aim vector!
  const aimLocalX = Math.abs(hero.aimX) > 0.1 ? Math.abs(hero.aimX) : (Math.abs(hero.aimY) > 0.9 ? 0 : 1);
  const aimAngle = Math.atan2(hero.aimY, aimLocalX);
  ctx.save();
  ctx.translate(2, -32 + bob);
  ctx.rotate(aimAngle);
  // Arm
  ctx.fillStyle = pal.primary;
  ctx.fillRect(-2, -3, 10, 6);
  // Weapon chassis + glowing barrel
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(5, -4, 18, 7);
  ctx.fillStyle = pal.gun;
  ctx.fillRect(9, -3, 17, 4);
  ctx.fillStyle = (WEAPON_META[hero.weapon] || WEAPON_META.N).color;
  ctx.fillRect(23, -2, 5, 3);
  if (hero.muzzleFlash > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(31, -1, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();
  ctx.restore();
  ctx.globalAlpha = 1;
  drawHeroOverheadTag(ctx, sx, sy - 62, labelText, pal.aura);
}

function drawHeroOverheadTag(ctx, x, y, text, color) {
  if (!text) return;
  ctx.save();
  ctx.font = '800 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = 'rgba(9, 8, 16, 0.78)';
  ctx.fillRect(x - w * 0.5, y - 11, w, 14);
  ctx.fillStyle = color || '#fde047';
  ctx.fillText(text, x, y - 1);
  ctx.restore();
}

export function drawEnemySprite(ctx, e, camX, simTime) {
  const sx = Math.round(e.renderX - camX);
  const sy = Math.round(e.renderY);
  const flash = e.flashTimer > 0;
  const dir = e.facing >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(sx, sy);

  if (e.kind === 'turret') {
    // Rotating armored wall gun pod
    ctx.fillStyle = flash ? '#fff' : '#334155';
    ctx.beginPath();
    ctx.arc(0, -18, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = flash ? '#fef08a' : '#dc2626';
    ctx.beginPath();
    ctx.arc(0, -18, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(e.aimAngle || 0);
    ctx.fillStyle = flash ? '#fff' : '#94a3b8';
    ctx.fillRect(4, -4, 24, 8);
    ctx.restore();
  } else if (e.kind === 'drone') {
    // Classic twin-winged Contra flying weapon pod
    const flap = Math.sin(simTime * 18) * 6;
    ctx.fillStyle = '#fde047';
    // Left & right wings
    ctx.beginPath();
    ctx.moveTo(-12, -16);
    ctx.lineTo(-29, -27 - flap);
    ctx.lineTo(-5, -21);
    ctx.moveTo(12, -16);
    ctx.lineTo(29, -27 - flap);
    ctx.lineTo(5, -21);
    ctx.fill();
    ctx.fillStyle = flash ? '#fff' : '#dc2626';
    ctx.beginPath();
    ctx.ellipse(0, -16, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-5, -19, 10, 6);
  } else {
    // Runner / Sniper / Heavy Gunner Soldier
    ctx.scale(dir, 1);
    const bodyCol = flash ? '#ffffff' : (e.kind === 'heavy' ? '#b91c1c' : e.kind === 'sniper' ? '#15803d' : '#1d4ed8');
    const trimCol = flash ? '#fef08a' : (e.kind === 'heavy' ? '#fbbf24' : '#ef4444');
    const stride = e.kind === 'runner' && e.onGround ? Math.sin(simTime * 14 + e.id) * 9 : 0;

    // Legs
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -17);
    ctx.lineTo(-4 - stride, -2);
    ctx.moveTo(2, -17);
    ctx.lineTo(4 + stride, -2);
    ctx.stroke();

    // Torso
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-8, -36, 16, 20);
    ctx.fillStyle = trimCol;
    ctx.fillRect(-8, -27, 16, 4);

    // Helmet & Visor
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-6, -48, 13, 12);
    ctx.fillStyle = trimCol;
    ctx.fillRect(1, -44, 7, 4);

    // Rifle
    ctx.save();
    ctx.translate(2, -31);
    ctx.rotate(e.aimLocalAngle || 0);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(3, -3, 19, 5);
    ctx.fillStyle = trimCol;
    ctx.fillRect(18, -2, 6, 3);
    ctx.restore();
  }

  ctx.restore();
}

export function drawPickupSprite(ctx, p, camX, simTime) {
  const sx = Math.round(p.x - camX);
  const sy = Math.round(p.y);
  const meta = WEAPON_META[p.badge] || WEAPON_META.S;

  ctx.save();
  ctx.translate(sx, sy - 16);

  // Classic flapping parachute if falling
  if (!p.onGround) {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, -22);
    ctx.lineTo(-4, -8);
    ctx.moveTo(12, -22);
    ctx.lineTo(4, -8);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, -22, 14, Math.PI, 0);
    ctx.fill();
  }

  // Flashing falcon badge box
  const pulse = 1 + Math.sin(simTime * 12) * 0.08;
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-14, -10, 28, 20);
  ctx.strokeStyle = meta.color;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-14, -10, 28, 20);

  ctx.fillStyle = meta.glow;
  ctx.fillRect(-11, -7, 22, 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.badge, 0, 1);

  ctx.restore();
}

export function drawBossSprite(ctx, boss, camX, simTime) {
  if (!boss || !boss.alive) return;
  const sx = Math.round(boss.x - camX);
  const sy = Math.round(boss.y);
  const flash = boss.flashTimer > 0;

  ctx.save();
  ctx.translate(sx, sy);

  // Massive Mecha-DATM Warden Chassis mounted into fortress gate
  ctx.fillStyle = flash ? '#fff' : '#1e293b';
  ctx.fillRect(-75, -245, 160, 245);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 4;
  ctx.strokeRect(-75, -245, 160, 245);

  // Armor plates + DATM emblem
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-60, -230, 130, 44);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MECHA-DATM CORE', 5, -203);

  // Lower shield doors & pulsing central Weak-Point Core
  const corePulse = 14 + Math.sin(simTime * 10) * 3;
  const coreColor = flash ? '#ffffff' : boss.shieldOpen ? '#ef4444' : '#475569';
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.arc(0, -108, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.arc(0, -108, corePulse, 0, Math.PI * 2);
  ctx.fill();
  if (boss.shieldOpen) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -108, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Twin Left & Right Autocannon Turret Pods
  for (const pod of boss.pods || []) {
    if (pod.hp <= 0) {
      // Burnt broken socket
      ctx.fillStyle = '#090d16';
      ctx.fillRect(pod.ox - 16, pod.oy - 14, 32, 28);
      continue;
    }
    ctx.save();
    ctx.translate(pod.ox, pod.oy);
    ctx.fillStyle = pod.flash > 0 ? '#fff' : '#dc2626';
    ctx.fillRect(-18, -14, 36, 28);
    ctx.rotate(pod.angle);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-28, -5, 28, 10);
    ctx.restore();
  }

  // Boss HP bar overhead in-world
  const pct = Math.max(0, boss.hp / boss.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(-68, -264, 146, 10);
  ctx.fillStyle = pct > 0.4 ? '#ef4444' : '#f59e0b';
  ctx.fillRect(-66, -262, 142 * pct, 6);

  ctx.restore();
}

export function drawBulletsAndEffects(ctx, bullets, particles, explosions, camX, simTime) {
  // Active player & enemy bullets
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b.active) continue;
    const sx = b.x - camX;
    const sy = b.y;

    ctx.save();
    if (b.weapon === 'L') {
      // Piercing long laser streak
      const ang = Math.atan2(b.vy, b.vx);
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(-24, -4, 42, 8);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-28, -2, 48, 4);
    } else if (b.weapon === 'F') {
      // Spinning Plasma Fireball
      ctx.translate(sx, sy);
      ctx.rotate(simTime * 20);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-6, -2, 12, 4);
    } else if (b.weapon === 'OVERDRIVE') {
      ctx.fillStyle = b.color || '#38bdf8';
      ctx.beginPath();
      ctx.arc(sx, sy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.owner === 'enemy') {
      // Glowing Contra orange/red enemy plasma orb
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const r = b.weapon === 'S' ? 6.5 : b.weapon === 'M' ? 5.5 : 4.8;
      ctx.fillStyle = b.color || '#fde047';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Pooled sparks & smoke
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const t = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = t;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - camX - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Classic multi-ring Contra Explosions
  for (let i = 0; i < explosions.length; i++) {
    const ex = explosions[i];
    if (!ex.active) continue;
    const prog = 1 - ex.life / ex.maxLife;
    const rad = ex.radius * (0.35 + prog * 0.9);
    const sx = ex.x - camX;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - prog);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(sx, ex.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(sx, ex.y, rad * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(sx, ex.y, rad * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
