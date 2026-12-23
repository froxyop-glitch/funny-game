/**
 * 2D Street Fighter II / Alpha Style Renderer — Large Articulated Fighter Sprites & DATM Dojo Stage
 * Features:
 *  - High-detail 2D articulated fighter rigs (~175px tall) for Naruto, Itachi, Zyrethia & Dr. Doom
 *  - Street Fighter poses: Bounce Idle, Guard Step, Dash, Crouch, Punch, Shoryuken Uppercut, Roundhouse Kick,
 *    Low Sweep, Flying Jump Kick, Hadouken Fireball Thrust, Super Freeze Beam, Block, Hit Stagger, KO Fall, Victory
 *  - Iconic 2D DATM Campus Gate Dojo stage with perspective checkered mat, swaying cheering spectators & sunset/night CRT
 */

export const HERO_PALETTES = {
  naruto: {
    id: 'naruto',
    name: 'Naruto',
    fullName: 'Naruto Uzumaki',
    skin: '#f6c29b',
    skinShade: '#d99a72',
    hair: '#facc15',
    primary: '#f97316',
    primaryShade: '#c2410c',
    secondary: '#1e293b',
    accent: '#38bdf8',
    headband: '#2563eb',
    aura: '#38bdf8',
    cape: '#1d4ed8',
    energy: '#60a5fa',
    energyCore: '#e0f2fe',
    scaleH: 1.0,
    scaleW: 1.0,
  },
  itachi: {
    id: 'itachi',
    name: 'Itachi',
    fullName: 'Itachi Uchiha',
    skin: '#f1c6b1',
    skinShade: '#c9937e',
    hair: '#0f172a',
    primary: '#111827',
    primaryShade: '#030712',
    secondary: '#dc2626',
    accent: '#ef4444',
    headband: '#334155',
    aura: '#e11d48',
    cape: '#0b0f19',
    energy: '#f43f5e',
    energyCore: '#ffe4e6',
    scaleH: 1.03,
    scaleW: 0.98,
  },
  zyrethia: {
    id: 'zyrethia',
    name: 'Zyrethia',
    fullName: 'Zyrethia',
    skin: '#f3d8cf',
    skinShade: '#cda79a',
    hair: '#e2e8f0',
    primary: '#18181b',
    primaryShade: '#09090b',
    secondary: '#a855f7',
    accent: '#d946ef',
    headband: '#7e22ce',
    aura: '#c084fc',
    cape: '#4c1d95',
    energy: '#a855f7',
    energyCore: '#fae8ff',
    scaleH: 1.01,
    scaleW: 0.94,
  },
  doom: {
    id: 'doom',
    name: 'Dr. Doom',
    fullName: 'Victor Von Doom',
    skin: '#94a3b8',
    skinShade: '#64748b',
    hair: '#14532d',
    primary: '#475569',
    primaryShade: '#334155',
    secondary: '#15803d',
    accent: '#22c55e',
    headband: '#166534',
    aura: '#22c55e',
    cape: '#14532d',
    energy: '#22c55e',
    energyCore: '#dcfce7',
    scaleH: 1.08,
    scaleW: 1.15,
  },
};

export const GROUND_Y = 468;

let floorCache = null;
function ensureStagePatterns(ctx) {
  if (floorCache) return floorCache;
  // Crisp perspective-tiled DATM courtyard slab
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#e7dfd3';
  g.fillRect(0, 0, 48, 48);
  g.fillRect(48, 48, 48, 48);
  g.fillStyle = '#8b4a42';
  g.fillRect(48, 0, 48, 48);
  g.fillRect(0, 48, 48, 48);
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 96, 96);
  floorCache = { mat: ctx.createPattern(c, 'repeat') };
  return floorCache;
}

export function drawStreetFighterStage(ctx, camX, vw, vh, simTime, superFlashAlpha = 0, shadowStyle = '3d') {
  const isNight = shadowStyle === 'shadow';
  const stageCenterScreen = vw * 0.5 - (camX - 640);

  // 1. Dramatic Arcade Sky (SF2 Suzaku Sunset vs Night CRT Tournament)
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  if (isNight) {
    sky.addColorStop(0, '#090314');
    sky.addColorStop(0.55, '#2d0c24');
    sky.addColorStop(1, '#c2410c');
  } else {
    sky.addColorStop(0, '#0d2b57');
    sky.addColorStop(0.45, '#1e6091');
    sky.addColorStop(0.82, '#f59e0b');
    sky.addColorStop(1, '#fde68a');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, vw, vh);

  // Arcade Sun / Crimson Eclipse behind DATM Gate
  const sunX = stageCenterScreen - (camX - 640) * 0.25 + 140;
  const sunY = 128;
  ctx.fillStyle = isNight ? 'rgba(249, 115, 22, 0.24)' : 'rgba(254, 240, 138, 0.25)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isNight ? '#ea580c' : '#fef08a';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 50, 0, Math.PI * 2);
  ctx.fill();

  // Drifting stylized arcade clouds (slow parallax)
  ctx.fillStyle = isNight ? 'rgba(251, 146, 60, 0.14)' : 'rgba(255, 255, 255, 0.22)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 - camX * 0.15 + simTime * 9) % (vw + 300)) - 140;
    const cy = 78 + (i % 2) * 34;
    ctx.beginPath();
    ctx.roundRect(cx, cy, 130, 22, 11);
    ctx.roundRect(cx + 28, cy - 12, 74, 22, 11);
    ctx.fill();
  }

  // Far pine/foothill silhouette behind gate
  const hillShift = -(camX - 640) * 0.28;
  ctx.fillStyle = isNight ? '#130b24' : '#183a37';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let hx = hillShift - 200; hx < vw + 260; hx += 170) {
    ctx.lineTo(hx, GROUND_Y - 120);
    ctx.lineTo(hx + 85, GROUND_Y - 185);
    ctx.lineTo(hx + 170, GROUND_Y - 115);
  }
  ctx.lineTo(vw + 260, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Swaying Pine Trees left & right of campus buildings
  const treeShift = stageCenterScreen;
  for (const tx of [-440, -330, 340, 460]) {
    const sx = treeShift + tx;
    const sway = Math.sin(simTime * 2.3 + tx) * 4;
    ctx.fillStyle = '#3f2318';
    ctx.fillRect(sx - 6, GROUND_Y - 255, 12, 255);
    ctx.fillStyle = isNight ? '#064e3b' : '#166534';
    for (let layer = 0; layer < 4; layer++) {
      const ly = GROUND_Y - 170 - layer * 34;
      const w = 66 - layer * 10;
      ctx.beginPath();
      ctx.moveTo(sx + sway, ly - 32);
      ctx.lineTo(sx - w, ly + 10);
      ctx.lineTo(sx + w, ly + 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Iconic D A T M Campus Gate Structure (centered cleanly behind fighters!)
  const gx = stageCenterScreen;
  const wallY = GROUND_Y - 196;

  // Campus main white/blue building facade visible through open archway
  ctx.fillStyle = isNight ? '#1e1b4b' : '#dbeafe';
  ctx.fillRect(gx - 210, GROUND_Y - 315, 420, 315);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(gx - 210, GROUND_Y - 305, 420, 20);
  ctx.fillRect(gx - 210, GROUND_Y - 252, 420, 14);
  ctx.fillStyle = '#334155';
  ctx.fillRect(gx - 185, GROUND_Y - 280, 370, 22);

  // Left & Right Brown/Blue/Gold Side Walls
  for (const side of [-1, 1]) {
    const wx = side < 0 ? gx - 590 : gx + 190;
    const ww = 400;
    ctx.fillStyle = isNight ? '#2a1614' : '#4a2b25';
    ctx.fillRect(wx, wallY, ww, 196);
    // Yellow middle stripe & white cross-trim
    ctx.fillStyle = '#facc15';
    ctx.fillRect(wx, wallY + 46, ww, 8);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(wx, wallY + 122, ww, 7);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(wx, GROUND_Y - 28, ww, 28);
    // Tiny security booth window on right wall
    if (side > 0) {
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(wx + 90, wallY - 14, 150, 72);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(wx + 100, wallY - 4, 130, 50);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(wx + 110, wallY + 6, 110, 30);
    }
  }

  // Gate Archway Pillars, Scalloped Red Awning & Yellow Overhead Frame
  ctx.fillStyle = '#1e40af';
  ctx.fillRect(gx - 196, GROUND_Y - 266, 30, 266);
  ctx.fillRect(gx + 166, GROUND_Y - 266, 30, 266);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(gx - 180, GROUND_Y - 236, 360, 30);
  // White decorative scallops along awning edge
  ctx.fillStyle = '#f8fafc';
  for (let ax = gx - 170; ax < gx + 170; ax += 20) {
    ctx.beginPath();
    ctx.moveTo(ax, GROUND_Y - 206);
    ctx.lineTo(ax + 10, GROUND_Y - 195);
    ctx.lineTo(ax + 20, GROUND_Y - 206);
    ctx.fill();
  }
  ctx.fillStyle = '#eab308';
  ctx.fillRect(gx - 208, GROUND_Y - 262, 416, 22);

  // Open White & Blue Iron Gates swung inside
  for (const side of [-1, 1]) {
    const ix = side < 0 ? gx - 160 : gx + 96;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ix, GROUND_Y - 148, 64, 148);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(ix + 4, GROUND_Y - 102, 56, 34);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ix + 4, GROUND_Y - 56, 56, 50);
    // Gate bars
    ctx.fillStyle = '#1e293b';
    for (let bx = ix + 10; bx < ix + 60; bx += 11) {
      ctx.fillRect(bx, GROUND_Y - 144, 3, 40);
    }
  }

  // Heroic D A T M Signboard Letters on Top of Canopy
  ctx.save();
  ctx.font = '900 50px "Segoe UI", Impact, sans-serif';
  ctx.textAlign = 'center';
  for (const [ch, col, ox] of [['D', '#38bdf8', -112], ['A', '#38bdf8', -38], ['T', '#ef4444', 38], ['M', '#38bdf8', 112]]) {
    ctx.fillStyle = '#090d16';
    ctx.fillText(ch, gx + ox + 3, GROUND_Y - 270);
    ctx.fillStyle = col;
    ctx.fillText(ch, gx + ox, GROUND_Y - 273);
  }
  ctx.restore();

  // Animated Cheering Campus Spectators (Classic SF2 Background Energy!)
  const specs = [
    { ox: -360, c1: '#38bdf8', c2: '#0f172a', spd: 5.5 },
    { ox: -305, c1: '#f59e0b', c2: '#1e293b', spd: 6.4 },
    { ox: 300, c1: '#e11d48', c2: '#0f172a', spd: 6.0 },
    { ox: 358, c1: '#22c55e', c2: '#1e293b', spd: 5.1 },
  ];
  for (const sp of specs) {
    const sx = gx + sp.ox;
    const bounce = Math.abs(Math.sin(simTime * sp.spd + sp.ox)) * 6;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(sx - 9, GROUND_Y - 36, 7, 36);
    ctx.fillRect(sx + 2, GROUND_Y - 36, 7, 36);
    ctx.fillStyle = sp.c1;
    ctx.fillRect(sx - 11, GROUND_Y - 66 - bounce, 22, 32);
    ctx.fillStyle = '#f3c6a5';
    ctx.beginPath();
    ctx.arc(sx, GROUND_Y - 76 - bounce, 8, 0, Math.PI * 2);
    ctx.fill();
    // Raised cheering fist
    ctx.fillStyle = sp.c1;
    ctx.fillRect(sx + 9, GROUND_Y - 82 - bounce * 1.4, 5, 20);
  }

  // Dramatic Super Combo Freeze Vignette (Classic SF Alpha Dark Flash!)
  if (superFlashAlpha > 0.01) {
    ctx.fillStyle = `rgba(4, 6, 18, ${Math.min(0.84, superFlashAlpha * 0.84)})`;
    ctx.fillRect(0, 0, vw, vh);
    ctx.strokeStyle = `rgba(250, 204, 21, ${superFlashAlpha * 0.55})`;
    ctx.lineWidth = 3;
    for (let r = 0; r < 12; r++) {
      const a = (r / 12) * Math.PI * 2 + simTime * 6;
      ctx.beginPath();
      ctx.moveTo(vw * 0.5 + Math.cos(a) * 110, vh * 0.45 + Math.sin(a) * 110);
      ctx.lineTo(vw * 0.5 + Math.cos(a) * 700, vh * 0.45 + Math.sin(a) * 700);
      ctx.stroke();
    }
  }

  // 2. Street Fighter Perspective Checkered Floor Mat
  const floorH = vh - GROUND_Y;
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, GROUND_Y - 4, vw, 6);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, GROUND_Y, vw, floorH);
  ctx.clip();
  const pat = ensureStagePatterns(ctx);
  ctx.translate(-((camX - 640) % 96), GROUND_Y);
  ctx.fillStyle = pat.mat;
  ctx.fillRect(-192, 0, vw + 384, floorH + 10);
  ctx.restore();

  // Floor horizon shadow & foreground dark vignette
  const fg = ctx.createLinearGradient(0, GROUND_Y, 0, vh);
  fg.addColorStop(0, 'rgba(0,0,0,0.34)');
  fg.addColorStop(0.28, 'rgba(0,0,0,0.0)');
  fg.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, GROUND_Y, vw, floorH);

  // Arena corner cones
  for (const cx of [-475, 475]) {
    const sx = gx + cx;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(sx - 13, GROUND_Y + 6);
    ctx.lineTo(sx - 5, GROUND_Y - 30);
    ctx.lineTo(sx + 5, GROUND_Y - 30);
    ctx.lineTo(sx + 13, GROUND_Y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(sx - 7, GROUND_Y - 17, 14, 6);
  }
}

// Helper for crisp cel-shaded capsule limbs with dark arcade ink outline
function drawLimb(ctx, x1, y1, x2, y2, w, fill, outline = '#090d16') {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = outline;
  ctx.lineWidth = w + 4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function drawStreetFighterCharacter(ctx, f, camX, vw, simTime) {
  const pal = HERO_PALETTES[f.charId] || HERO_PALETTES.naruto;
  const screenX = Math.round(vw * 0.5 + (f.renderX - camX));
  const screenY = Math.round(f.renderY);
  const dir = f.facing >= 0 ? 1 : -1;

  // Dynamic ground shadow right below fighter at GROUND_Y
  const heightAbove = Math.max(0, GROUND_Y - f.renderY);
  const shadScale = Math.max(0.45, 1 - heightAbove / 320);
  ctx.fillStyle = `rgba(5, 8, 15, ${(0.52 * shadScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(screenX, GROUND_Y + 6, 42 * shadScale * pal.scaleW, 11 * shadScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // KO / Hitdown horizontal knockdown check
  if (f.state === 'ko' || f.knockdownTimer > 0) {
    ctx.save();
    ctx.translate(screenX, screenY - 18);
    ctx.scale(dir, 1);
    ctx.rotate(-Math.PI * 0.48);
    drawArticulatedHeroBody(ctx, f, pal, simTime, 'hit', 0);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(screenX, screenY);
  ctx.scale(dir * pal.scaleW, pal.scaleH);

  // Brief hit/invuln white strobe flash
  if (f.hitFlash > 0 && Math.floor(simTime * 35) % 2 === 0) {
    ctx.filter = 'brightness(1.8) saturate(1.4)';
  }

  drawArticulatedHeroBody(ctx, f, pal, simTime, f.state, f.stateProgress || 0);
  ctx.restore();
}

function drawArticulatedHeroBody(ctx, f, pal, simTime, state, prog) {
  const isCrouch = state === 'crouch' || state === 'lowkick';
  const bounce = state === 'idle' ? Math.sin(simTime * 8.5) * 4 : 0;
  const walkSin = state === 'walk' ? Math.sin(f.animPhase * 11) : 0;

  // Default balanced Street Fighter martial arts stance joint offsets
  let hipY = isCrouch ? -54 : -84 + bounce;
  let torsoLean = state === 'dash' ? 0.28 : isCrouch ? 0.14 : 0.08;

  // Leg coordinates (Back leg, Front leg)
  let bKneeX = -16;
  let bKneeY = isCrouch ? -24 : -42;
  let bFootX = -26;
  let bFootY = -5;

  let fKneeX = 20;
  let fKneeY = isCrouch ? -28 : -44;
  let fFootX = 25;
  let fFootY = -5;

  // Arm coordinates (Back fist, Lead fist)
  let bElbX = -14;
  let bElbY = hipY - 26;
  let bHandX = 8;
  let bHandY = hipY - 34;

  let fElbX = 18;
  let fElbY = hipY - 20;
  let fHandX = 36;
  let fHandY = hipY - 38;

  let atkArc = null;

  // Motion-specific Street Fighter Keyframes
  if (state === 'walk') {
    bFootX = -22 - walkSin * 20;
    bKneeX = -10 - walkSin * 12;
    fFootX = 22 + walkSin * 20;
    fKneeX = 12 + walkSin * 12;
    bHandX += walkSin * 7;
    fHandX -= walkSin * 7;
  } else if (state === 'dash') {
    hipY = -74;
    bKneeX = -26;
    bFootX = -46;
    fKneeX = 26;
    fFootX = 42;
    bHandX = -24;
    bHandY = hipY - 24;
    fHandX = 28;
    fHandY = hipY - 28;
  } else if (state === 'jump') {
    hipY = -78;
    bKneeX = -18;
    bKneeY = -48;
    bFootX = -24;
    bFootY = -22;
    fKneeX = 22;
    fKneeY = -52;
    fFootX = 16;
    fFootY = -24;
  } else if (state === 'block') {
    hipY = f.crouch ? -54 : -80;
    torsoLean = -0.06;
    fElbX = 20;
    fElbY = hipY - 26;
    fHandX = 22;
    fHandY = hipY - 56;
    bElbX = 12;
    bElbY = hipY - 22;
    bHandX = 16;
    bHandY = hipY - 48;
  } else if (state === 'punch') {
    const ext = Math.sin(Math.min(1, prog * 1.4) * Math.PI);
    torsoLean = 0.24 * ext;
    fElbX = 22 + ext * 26;
    fElbY = hipY - 38;
    fHandX = 34 + ext * 54;
    fHandY = hipY - 40;
    bHandX = -10;
    bHandY = hipY - 28;
    if (ext > 0.35) atkArc = { kind: 'punch', x: fHandX, y: fHandY, alpha: ext };
  } else if (state === 'uppercut') {
    // Classic Rising Dragon Shoryuken Uppercut!
    const ext = Math.sin(Math.min(1, prog * 1.25) * Math.PI);
    torsoLean = -0.14;
    hipY = -88;
    fKneeX = 18;
    fKneeY = -50;
    fFootX = 12;
    fFootY = -20;
    bFootX = -14;
    bFootY = -8;
    fElbX = 14;
    fElbY = hipY - 60 - ext * 16;
    fHandX = 18;
    fHandY = hipY - 92 - ext * 22;
    bHandX = -16;
    bHandY = hipY - 14;
    atkArc = { kind: 'uppercut', x: fHandX, y: fHandY, alpha: Math.max(0.4, ext) };
  } else if (state === 'kick') {
    // High Roundhouse Kick!
    const ext = Math.sin(Math.min(1, prog * 1.35) * Math.PI);
    torsoLean = -0.26 * ext;
    bFootX = -14;
    bFootY = -4;
    fKneeX = 22 + ext * 24;
    fKneeY = hipY - 8 - ext * 18;
    fFootX = 30 + ext * 56;
    fFootY = hipY - 6 - ext * 28;
    bHandX = -18;
    bHandY = hipY - 34;
    fHandX = 10;
    fHandY = hipY - 46;
    if (ext > 0.35) atkArc = { kind: 'kick', x: fFootX, y: fFootY, alpha: ext };
  } else if (state === 'lowkick') {
    // Crouching Dragon Sweep!
    const ext = Math.sin(Math.min(1, prog * 1.35) * Math.PI);
    hipY = -46;
    torsoLean = -0.22 * ext;
    bKneeX = -12;
    bKneeY = -20;
    bFootX = -22;
    bFootY = -5;
    fKneeX = 24 + ext * 24;
    fKneeY = -12;
    fFootX = 32 + ext * 58;
    fFootY = -7;
    if (ext > 0.35) atkArc = { kind: 'sweep', x: fFootX, y: fFootY, alpha: ext };
  } else if (state === 'jumpkick') {
    // Diving Side-Kick!
    hipY = -72;
    torsoLean = -0.34;
    bKneeX = -16;
    bKneeY = -46;
    bFootX = -24;
    bFootY = -26;
    fKneeX = 28;
    fKneeY = -46;
    fFootX = 68;
    fFootY = -26;
    atkArc = { kind: 'kick', x: fFootX, y: fFootY, alpha: 0.9 };
  } else if (state === 'fireball' || state === 'super') {
    // Hadouken Two-Handed Double Palm Thrust!
    const thrust = Math.min(1, prog * 2.2);
    torsoLean = 0.25 * thrust;
    bElbX = 12 + thrust * 18;
    bElbY = hipY - 28;
    bHandX = 28 + thrust * 24;
    bHandY = hipY - 30;
    fElbX = 14 + thrust * 20;
    fElbY = hipY - 36;
    fHandX = 30 + thrust * 26;
    fHandY = hipY - 36;
    atkArc = { kind: 'hadouken', x: fHandX + 10, y: (fHandY + bHandY) * 0.5, alpha: 0.95 };
  } else if (state === 'hit') {
    torsoLean = -0.32;
    bHandX = -26;
    bHandY = hipY - 40;
    fHandX = 22;
    fHandY = hipY - 62;
  } else if (state === 'victory') {
    torsoLean = -0.04;
    fElbX = 10;
    fElbY = hipY - 56;
    fHandX = 16;
    fHandY = hipY - 94;
  }

  // Flowing Scarf / Akatsuki Coat / Doom Cape trailing dynamically behind shoulder
  const shoulderX = Math.sin(torsoLean) * 44;
  const shoulderY = hipY - Math.cos(torsoLean) * 44;
  const flap = Math.sin(simTime * 11) * 8;
  ctx.fillStyle = pal.cape;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(shoulderX - 8, shoulderY + 6);
  ctx.quadraticCurveTo(-48 - Math.abs(f.vx || 0) * 0.05, shoulderY + 26 + flap, -42, hipY + 38 + flap * 0.6);
  ctx.lineTo(-4, hipY + 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Back Arm & Back Leg (drawn behind torso)
  drawLimb(ctx, shoulderX - 4, shoulderY + 10, bElbX, bElbY, 13, pal.primaryShade);
  drawLimb(ctx, bElbX, bElbY, bHandX, bHandY, 12, pal.skinShade);
  // Glove/Gauntlet cuff
  ctx.fillStyle = pal.accent;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(bHandX, bHandY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawLimb(ctx, -4, hipY + 4, bKneeX, bKneeY, 18, pal.primaryShade);
  drawLimb(ctx, bKneeX, bKneeY, bFootX, bFootY, 16, pal.secondary);
  // Boot (reset strokeStyle/lineWidth after drawLimb!)
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bFootX - 10, bFootY - 6, 26, 11, 4);
  ctx.fill();
  ctx.stroke();

  // Athletic Street Fighter Torso + Belt + Character Coat Details
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(torsoLean);
  ctx.fillStyle = pal.primary;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-18, -50, 36, 54, 10);
  ctx.fill();
  ctx.stroke();

  // Collar / Emblem / Belt details
  ctx.fillStyle = pal.secondary;
  ctx.fillRect(-17, -12, 34, 9);
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(-14, -49);
  ctx.lineTo(0, -32);
  ctx.lineTo(14, -49);
  ctx.fill();
  if (f.charId === 'itachi') {
    // Red cloud motif on chest
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-5, -26, 5, 0, Math.PI * 2);
    ctx.arc(7, -34, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Front Leg + Boot
  drawLimb(ctx, 6, hipY + 4, fKneeX, fKneeY, 19, pal.primary);
  drawLimb(ctx, fKneeX, fKneeY, fFootX, fFootY, 16, pal.secondary);
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(fFootX - 10, fFootY - 6, 27, 11, 4);
  ctx.fill();
  ctx.stroke();

  // Head + Character-Unique Hair / Hood / Visor / Headband Tails!
  const headX = shoulderX + 4;
  const headY = shoulderY - 14;
  ctx.save();
  ctx.translate(headX, headY);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3;

  // Head base
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (f.charId === 'naruto') {
    // Iconic spiky blonde hair & blue Leaf headband + trailing ties
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.moveTo(-16, -4);
    ctx.lineTo(-14, -22);
    ctx.lineTo(-4, -14);
    ctx.lineTo(2, -26);
    ctx.lineTo(9, -15);
    ctx.lineTo(18, -22);
    ctx.lineTo(16, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.headband;
    ctx.fillRect(-16, -10, 32, 7);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, -9, 12, 5);
    // Waving headband tails!
    drawLimb(ctx, -16, -7, -36, -12 + Math.sin(simTime * 14) * 5, 5, pal.headband);
  } else if (f.charId === 'itachi') {
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.arc(0, -5, 17, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-16, -8, 7, 16);
    ctx.fillStyle = pal.headband;
    ctx.fillRect(-16, -10, 32, 6);
    // Sharingan crimson eye
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(7, -2, 6, 4);
  } else if (f.charId === 'zyrethia') {
    // White windswept locks + onyx cyber visor + shoulder katana hilt
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(-20, -24, 5, 22);
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    ctx.arc(-2, -4, 17, Math.PI * 0.9, 0.05);
    ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(4, -4, 12, 5);
  } else {
    // Victor Von Doom iron hood + steel faceplate + emerald visor glow
    ctx.fillStyle = pal.cape;
    ctx.beginPath();
    ctx.arc(-1, -1, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(-7, -11, 22, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(4, -5, 9, 4);
  }
  ctx.restore();

  // Front Lead Arm & Fist
  drawLimb(ctx, shoulderX + 4, shoulderY + 12, fElbX, fElbY, 14, pal.primary);
  drawLimb(ctx, fElbX, fElbY, fHandX, fHandY, 13, pal.skin);
  ctx.fillStyle = pal.accent;
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(fHandX, fHandY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Elemental Attack Arcs & Impact Glints (Shoryuken, Punch, Roundhouse, Hadouken glow)
  if (atkArc) {
    ctx.save();
    ctx.globalAlpha = atkArc.alpha;
    if (atkArc.kind === 'uppercut') {
      // Rising dragon flame plume
      const gr = ctx.createRadialGradient(atkArc.x, atkArc.y, 4, atkArc.x, atkArc.y, 44);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.4, pal.energy);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(atkArc.x, atkArc.y + 18, 28, 56, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (atkArc.kind === 'kick' || atkArc.kind === 'sweep') {
      ctx.strokeStyle = pal.energy;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, atkArc.y + 10, 74, -0.55, 0.35);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, atkArc.y + 10, 72, -0.45, 0.25);
      ctx.stroke();
    } else {
      const gr = ctx.createRadialGradient(atkArc.x, atkArc.y, 3, atkArc.x, atkArc.y, 32);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.45, pal.energy);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(atkArc.x, atkArc.y, 32, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawFireballsAndSparks(ctx, fireballs, sparks, popups, camX, vw, simTime) {
  // 1. Hadouken / Elemental Fireball Projectiles & Super Beams
  for (let i = 0; i < fireballs.length; i++) {
    const b = fireballs[i];
    if (!b.active) continue;
    const sx = vw * 0.5 + (b.x - camX);
    const sy = b.y;
    const dir = b.vx >= 0 ? 1 : -1;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(dir, 1);

    if (b.isSuper) {
      // Shinku Super Combo Giant Multi-Wave Energy Blast!
      const gr = ctx.createRadialGradient(0, 0, 6, 0, 0, 56);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.4, b.coreColor || '#e0f2fe');
      gr.addColorStop(0.75, b.color || '#38bdf8');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(-28, 0, 82, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(6, 0, 32, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic Hand-Blast Fireball Orb + Comet Tail
      const pulse = 1 + Math.sin(simTime * 34 + i) * 0.14;
      ctx.scale(pulse, pulse);
      const gr = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.45, b.coreColor || '#fef08a');
      gr.addColorStop(0.8, b.color || '#38bdf8');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(-12, 0, 36, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, 0, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Classic Street Fighter Hit-Sparks & Block Shields
  for (let i = 0; i < sparks.length; i++) {
    const p = sparks[i];
    if (!p.active) continue;
    const sx = vw * 0.5 + (p.x - camX);
    const t = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = t;
    if (p.kind === 'burst') {
      ctx.translate(sx, p.y);
      ctx.rotate(p.rot || 0);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4;
      const rad = p.size * (1.6 - t * 0.7);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rad * 0.35, Math.sin(a) * rad * 0.35);
        ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.38, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(sx - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.restore();
  }

  // 3. Arcade Floating Callouts ("COUNTER!", "GUARD BREAK!", "DAMAGE!")
  for (let i = 0; i < popups.length; i++) {
    const pop = popups[i];
    if (!pop.active) continue;
    const sx = vw * 0.5 + (pop.x - camX);
    ctx.save();
    ctx.globalAlpha = Math.min(1, pop.life * 2.2);
    ctx.font = '900 18px "Segoe UI", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#090d16';
    ctx.fillText(pop.text, sx + 2, pop.y + 2);
    ctx.fillStyle = pop.color || '#fde047';
    ctx.fillText(pop.text, sx, pop.y);
    ctx.restore();
  }
}
