/**
 * High-Quality 3D Skeletal Physics, Cloth/Cloak Solver, Landing Knee Compression & Active-Ragdoll Layer.
 * Applied post-AnimationMixer using world-space conjugated quaternion deltas so every rig
 * (Blender Humanoid, Mixamo, 3dsMax Biped) responds physically in unified arena world coordinates.
 */

import * as THREE from 'three';

const WORLD_X = new THREE.Vector3(1, 0, 0);
const WORLD_Y = new THREE.Vector3(0, 1, 0);
const WORLD_Z = new THREE.Vector3(0, 0, 1);

const _qParent = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qDeltaWorld = new THREE.Quaternion();
const _qDeltaLocal = new THREE.Quaternion();
const _qAxis = new THREE.Quaternion();
const _vWorldPos = new THREE.Vector3();

function stepSpring(state, key, velKey, target, stiffness, damping, dt) {
  const disp = state[key] - target;
  const acc = -stiffness * disp - damping * state[velKey];
  state[velKey] += acc * dt;
  state[key] += state[velKey] * dt;
  return state[key];
}

function applyWorldAxisDelta(bone, axisVec, angleRad) {
  if (!bone || !bone.parent || Math.abs(angleRad) < 1e-4) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_qParent);
  _qParentInv.copy(_qParent).invert();
  _qDeltaWorld.setFromAxisAngle(axisVec, angleRad);
  _qDeltaLocal.copy(_qParentInv).multiply(_qDeltaWorld).multiply(_qParent);
  bone.quaternion.premultiply(_qDeltaLocal);
}

function findBone(root, exactList, regexList = []) {
  let found = null;
  for (const name of exactList) {
    root.traverse((o) => {
      if (!found && o.name === name) found = o;
    });
    if (found) return found;
  }
  for (const rx of regexList) {
    root.traverse((o) => {
      if (!found && o.isBone !== false && rx.test(o.name)) found = o;
    });
    if (found) return found;
  }
  return found;
}

export class CharacterPhysicsRig {
  constructor(root, charId) {
    this.root = root;
    this.charId = charId;

    this.bones = {
      hips: findBone(root, ['Hips', 'mixamorig:Hips_02_8', 'bone_Hips_02', 'bone_Hips_Dummy_056'], [/hips/i]),
      spine: findBone(root, ['Spine', 'mixamorig:Spine_03_9', 'bone_Spine_03'], [/^spine$/i, /spine_03/i]),
      spine1: findBone(root, ['Spine1', 'mixamorig:Spine2_05_11', 'mixamorig:Spine1_04_10', 'bone_Spine1_04'], [/spine[12]/i]),
      neck: findBone(root, ['Neck', 'mixamorig:Neck_06_46', 'bone_Neck_047'], [/neck/i]),
      head: findBone(root, ['Head', 'mixamorig:Head_07_53', 'bone_Head_048'], [/^head/i]),
      thighL: findBone(root, ['Thigh.L', 'mixamorig:LeftUpLeg_068_98', 'bone_LeftLegUpper_0106'], [/thigh\.l|leftupleg|leftlegupper/i]),
      thighR: findBone(root, ['Thigh.R', 'mixamorig:RightUpLeg_074_91', 'bone_RightLegUpper_0109'], [/thigh\.r|rightupleg|rightlegupper/i]),
      shinL: findBone(root, ['Shin.L', 'mixamorig:LeftLeg_069_99', 'bone_LeftLeg_00'], [/shin\.l|leftleg_0/i]),
      shinR: findBone(root, ['Shin.R', 'mixamorig:RightLeg_075_92', 'bone_RightLeg_0110'], [/shin\.r|rightleg_0/i]),
      footL: findBone(root, ['Foot.L', 'mixamorig:LeftFoot_070_100', 'bone_LeftAnkle_01'], [/foot\.l|leftfoot|leftankle/i]),
      footR: findBone(root, ['Foot.R', 'mixamorig:RightFoot_076_93', 'bone_RightAnkle_0111'], [/foot\.r|rightfoot|rightankle/i]),
      armL: findBone(root, ['UpperArm.L', 'mixamorig:LeftArm_011_58', 'bone_LeftArm_06'], [/upperarm\.l|leftarm_0/i]),
      armR: findBone(root, ['UpperArm.R', 'mixamorig:RightArm_040_13', 'bone_RightArm_027'], [/upperarm\.r|rightarm_0/i]),
      handL: findBone(root, ['Hand.L', 'mixamorig:LeftHand_013_60', 'bone_LeftHand_08'], [/hand\.l|lefthand_0/i]),
      handR: findBone(root, ['Hand.R', 'mixamorig:RightHand_042_15', 'bone_RightHand_029'], [/hand\.r|righthand_0/i]),
    };

    // Scale metric -> local hip displacement cleanly whether rig uses meters (0.85) or cm (85.85)
    const restHipY = Math.abs(this.bones.hips?.position?.y || 0.85);
    this.hipUnitScale = restHipY > 10 ? 100.0 : 1.0;

    // Collect hierarchical cloak/hemline chains (Doom Cape & Itachi Akatsuki Coat)
    this.clothChains = this._discoverClothChains(root);

    this._touchedBones = [];
    this._savedTransforms = new Map();
    this._lastHipDelta = 0;

    this.state = {
      hipDrop: 0,
      hipDropVel: 0,
      spinePitch: 0,
      spinePitchVel: 0,
      spineRoll: 0,
      spineRollVel: 0,
      headPitch: 0,
      headPitchVel: 0,
      headRoll: 0,
      headRollVel: 0,
      limbFlail: 0,
      limbFlailVel: 0,
      cloakSwing: 0,
      cloakSwingVel: 0,
      cloakLift: 0,
      cloakLiftVel: 0,
      prevVelX: 0,
      impactTimer: 0,
    };
  }

  _discoverClothChains(root) {
    const chains = [];
    const isCloth = (o) => (/^Cloak(_|\.)/i.test(o.name) || /^Hemline_.*Bone\d+/i.test(o.name)) && !o.name.includes('_end');
    const trace = (node, curChain) => {
      if (isCloth(node)) {
        curChain.push(node);
      }
      const kids = (node.children || []).filter(isCloth);
      if (kids.length === 0) {
        if (curChain.length > 0) chains.push(curChain);
      } else if (kids.length === 1) {
        trace(kids[0], curChain);
      } else {
        if (curChain.length > 0) chains.push(curChain);
        for (const k of kids) trace(k, []);
      }
    };
    root.traverse((o) => {
      if (isCloth(o) && (!o.parent || !isCloth(o.parent))) {
        trace(o, []);
      }
    });
    return chains;
  }

  beginFrame() {
    // Restore exact pre-physics transforms on touched bones before AnimationMixer evaluates the next frame,
    // preventing cumulative spin on un-keyframed cloth/cloak/hemline chains!
    if (this.bones.hips && this._lastHipDelta !== 0) {
      this.bones.hips.position.y -= this._lastHipDelta;
      this._lastHipDelta = 0;
    }
    for (const [bone, q] of this._savedTransforms) {
      bone.quaternion.copy(q);
    }
    this._savedTransforms.clear();
  }

  _saveBone(bone) {
    if (!bone || this._savedTransforms.has(bone)) return;
    this._savedTransforms.set(bone, bone.quaternion.clone());
  }

  reset() {
    this.beginFrame();
    for (const k of Object.keys(this.state)) {
      this.state[k] = 0;
    }
  }

  onImpulseImpact(dirSign, strength = 1.0, isHigh = true, knockUp = 0) {
    const s = this.state;
    const mag = THREE.MathUtils.clamp(strength, 0.3, 1.8);
    // Whiplash back along hit vector (dirSign = knockback direction +1 right / -1 left)
    s.spineRollVel -= dirSign * (isHigh ? 7.5 : 4.2) * mag;
    s.headRollVel -= dirSign * (isHigh ? 13.5 : 5.5) * mag;
    s.headPitchVel += (isHigh ? 6.0 : -3.5) * mag;
    s.hipDropVel -= (1.1 + mag * 0.8);
    s.cloakSwingVel += dirSign * 6.5 * mag;
    s.cloakLiftVel += (2.4 + knockUp * 0.5) * mag;
    s.limbFlailVel += dirSign * 8.0 * mag;
    s.impactTimer = 0.28;
  }

  onLanding(impactSpeed) {
    const strength = THREE.MathUtils.clamp((impactSpeed - 1.5) / 7.0, 0.15, 1.0);
    this.state.hipDropVel -= 2.6 * strength;
    this.state.spinePitchVel += 3.8 * strength;
    this.state.cloakLiftVel += 4.2 * strength;
    this.state.headPitchVel += 2.2 * strength;
  }

  onJumpLaunch() {
    this.state.hipDropVel += 1.6;
    this.state.spinePitchVel -= 2.4;
    this.state.cloakLiftVel -= 3.2;
  }

  getStrikeWorldPos(kind, fallbackPos) {
    this.root.updateMatrixWorld(true);
    let bone = null;
    if (kind === 'kick' || kind === 'lowkick' || kind === 'jumpkick') {
      bone = this.bones.footR || this.bones.footL;
    } else if (kind === 'punch' || kind === 'uppercut') {
      bone = this.bones.handR || this.bones.handL;
    } else {
      bone = this.bones.spine1 || this.bones.spine || this.bones.hips;
    }
    if (!bone) return fallbackPos.clone();
    bone.getWorldPosition(_vWorldPos);
    if (Number.isNaN(_vWorldPos.x)) return fallbackPos.clone();
    return _vWorldPos.clone();
  }

  update(fighter, foe, dt, simTime) {
    const s = this.state;
    const facing = fighter.yaw >= 0 ? 1 : -1;
    const vx = fighter.vel.x || 0;
    const vy = fighter.vel.y || 0;
    const accelX = clamp((vx - s.prevVelX) / Math.max(dt, 0.008), -28, 28);
    s.prevVelX = vx;

    if (s.impactTimer > 0) s.impactTimer = Math.max(0, s.impactTimer - dt);

    // 1. Target kinetic leans from acceleration, block, hit & crouch
    const targetHipDrop = fighter.state === 'hit' ? -0.05 : fighter.crouch ? -0.04 : 0;
    const targetSpineRoll =
      fighter.state === 'dash'
        ? -facing * 0.16
        : fighter.state === 'idle' && Math.abs(vx) > 0.5
          ? -Math.sign(vx) * 0.08 - accelX * 0.004
          : fighter.state === 'hit'
            ? -facing * 0.18
            : 0;
    const targetSpinePitch = fighter.blocking ? 0.09 : Math.abs(vx) > 2.2 ? 0.06 : 0;

    // Head looks toward foe altitude cleanly while stabilized against body roll
    let dyFoe = 0;
    if (foe) {
      const d = Math.max(1.0, Math.abs(foe.pos.x - fighter.pos.x));
      dyFoe = THREE.MathUtils.clamp((foe.pos.y - fighter.pos.y) / d, -0.35, 0.45);
    }
    const targetHeadPitch = -dyFoe * 0.42 - targetSpinePitch * 0.5;
    const targetHeadRoll = -targetSpineRoll * 0.55;

    // Cloak target swing reacts to horizontal velocity + vertical drop + ambient courtyard breeze
    const wind = Math.sin(simTime * 2.6 + fighter.slot * 1.9) * 0.06 + Math.sin(simTime * 5.1) * 0.025;
    const targetCloakSwing = THREE.MathUtils.clamp(-vx * 0.065 + wind * facing, -0.45, 0.45);
    const targetCloakLift = THREE.MathUtils.clamp(-vy * 0.05 + (fighter.state === 'dash' ? 0.22 : 0.04) + wind, -0.18, 0.42);
    const targetLimbFlail = fighter.state === 'ko' || (!fighter.onGround && fighter.state === 'hit')
      ? Math.sin(simTime * 16 + fighter.slot) * 0.26
      : 0;

    stepSpring(s, 'hipDrop', 'hipDropVel', targetHipDrop, 190, 17, dt);
    stepSpring(s, 'spineRoll', 'spineRollVel', targetSpineRoll, 165, 14, dt);
    stepSpring(s, 'spinePitch', 'spinePitchVel', targetSpinePitch, 150, 14, dt);
    stepSpring(s, 'headPitch', 'headPitchVel', targetHeadPitch, 185, 15, dt);
    stepSpring(s, 'headRoll', 'headRollVel', targetHeadRoll, 145, 12, dt);
    stepSpring(s, 'cloakSwing', 'cloakSwingVel', targetCloakSwing, 75, 7.2, dt);
    stepSpring(s, 'cloakLift', 'cloakLiftVel', targetCloakLift, 68, 6.8, dt);
    stepSpring(s, 'limbFlail', 'limbFlailVel', targetLimbFlail, 95, 7.5, dt);

    // 2. Apply Hip Drop + Knee Absorption Squat (post AnimationMixer)
    const hipDropClamped = clamp(s.hipDrop, -0.14, 0.05);
    if (this.bones.hips && Math.abs(hipDropClamped) > 0.002) {
      const hipDelta = hipDropClamped * this.hipUnitScale;
      this.bones.hips.position.y += hipDelta;
      this._lastHipDelta = hipDelta;
      const kneeAngle = Math.max(0, -hipDropClamped * 3.8);
      if (kneeAngle > 0.01) {
        for (const b of [this.bones.thighL, this.bones.thighR, this.bones.shinL, this.bones.shinR]) this._saveBone(b);
        applyWorldAxisDelta(this.bones.thighL, WORLD_Z, -facing * kneeAngle * 0.65);
        applyWorldAxisDelta(this.bones.thighR, WORLD_Z, -facing * kneeAngle * 0.65);
        applyWorldAxisDelta(this.bones.shinL, WORLD_Z, facing * kneeAngle * 1.15);
        applyWorldAxisDelta(this.bones.shinR, WORLD_Z, facing * kneeAngle * 1.15);
      }
    }

    // 3. Apply Spine Flex & Neck/Head Whip + Tracking in World Coordinates
    for (const b of [this.bones.spine, this.bones.spine1, this.bones.neck, this.bones.head]) this._saveBone(b);
    applyWorldAxisDelta(this.bones.spine, WORLD_Z, s.spineRoll * 0.55);
    applyWorldAxisDelta(this.bones.spine, WORLD_X, s.spinePitch * 0.5);
    applyWorldAxisDelta(this.bones.spine1, WORLD_Z, s.spineRoll * 0.65);
    applyWorldAxisDelta(this.bones.spine1, WORLD_X, s.spinePitch * 0.5);
    applyWorldAxisDelta(this.bones.neck, WORLD_Z, s.headRoll * 0.45);
    applyWorldAxisDelta(this.bones.head, WORLD_Z, s.headRoll * 0.55);
    applyWorldAxisDelta(this.bones.head, WORLD_X, s.headPitch);

    // 4. Active-Ragdoll Juggle / KO Limb Flail Physics
    if (Math.abs(s.limbFlail) > 0.01) {
      for (const b of [this.bones.armL, this.bones.armR, this.bones.thighL, this.bones.thighR]) this._saveBone(b);
      applyWorldAxisDelta(this.bones.armL, WORLD_Z, s.limbFlail * 1.15);
      applyWorldAxisDelta(this.bones.armR, WORLD_Z, -s.limbFlail * 1.15);
      if (fighter.state === 'ko' || !fighter.onGround) {
        applyWorldAxisDelta(this.bones.thighL, WORLD_Z, -s.limbFlail * 0.7);
        applyWorldAxisDelta(this.bones.thighR, WORLD_Z, s.limbFlail * 0.7);
      }
    }

    // 5. Progressive Secondary Cloth/Cloak Wave Simulation (Itachi Coat & Doom Cape)
    for (let c = 0; c < this.clothChains.length; c++) {
      const chain = this.clothChains[c];
      for (let idx = 0; idx < chain.length; idx++) {
        this._saveBone(chain[idx]);
        const phaseWave = Math.sin(simTime * 5.2 - idx * 0.75 + c * 0.6) * (0.025 + Math.abs(vx) * 0.015);
        const linkAtten = 0.55 + idx * 0.14;
        applyWorldAxisDelta(chain[idx], WORLD_Z, (s.cloakSwing + phaseWave) * linkAtten * 0.36);
        applyWorldAxisDelta(chain[idx], WORLD_X, (s.cloakLift + Math.abs(phaseWave) * 0.5) * linkAtten * 0.28);
      }
    }
  }
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
