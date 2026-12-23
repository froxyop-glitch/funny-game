# Shadow Arena 3D — DATM Gate (High-Quality Character Physics)

A cross-platform **3D Street Fighter / Shadow Fight–inspired martial arts fighting game** featuring **Naruto Uzumaki**, **Itachi Uchiha**, **Zyrethia (The Onyx Ghostblade)**, and **Victor Von Doom** inside a 3D Draco-compressed **DATM Campus Gate** arena—powered by **Cannon-es rigid-body physics**, **3D procedural skeletal character physics** (cloth/cloak chains, landing hip-knee absorption, spine/neck impact whip, head tracking, and active ragdoll KO reactions), **PC Fullscreen (`Esc`)**, **Mobile Landscape View Mode**, and **1v1 Online Room ID Multiplayer**.

**Author:** [Subhadip Sengupta](https://github.com/froxyop-glitch)

![Shadow Arena at DATM Gate](docs/screenshots/arena-pc.png)

## Screenshots

| Shinobi Shadow Lobby | Shadow Silhouette Mode | Mobile Touch Controls |
| :---: | :---: | :---: |
| ![Shadow Lobby](docs/screenshots/lobby.png) | ![Shadow Silhouette](docs/screenshots/arena-shadow.png) | ![Mobile Controls](docs/screenshots/arena-mobile.png) |

---

## Features

- **Playable Rigged 3D Heroes:**
  - **Naruto Uzumaki** (`char_naruto.glb`) — agile movement, dashes, rising uppercuts, chakra Hadouken blast, and Rasengan Shadow Surge.
  - **Itachi Uchiha** (`char_itachi.glb`) — extended kicks, crouching sweeps, simulated Akatsuki trenchcoat hemline physics, and Amaterasu Shadow Surge.
  - **Zyrethia — The Onyx Ghostblade** (`char_zyrethia.glb`) — armored cyber-onyx blademaster with swift slashes, stiletto high kicks, and Phantom Edge Surge.
  - **Victor Von Doom** (`char_doom.glb`) — iron-clad juggernaut with Mixamo-rigged dynamic green cape chain simulation, heavy gauntlets, and Doom Photon Surge.
- **High-Quality 3D Character Physics (`src/characterPhysics.js` + `cannon-es`):**
  - **Skeletal Secondary Physics (`CharacterPhysicsRig`):** World-space conjugated spring-damper simulation layered cleanly post-animation across `Hips`, `Spine`, `Spine1`, `Neck`, `Head`, limbs, **Doom's multi-link `Cloak.*` cape chains**, and **Itachi's `Hemline_*` coat chains**.
  - **Landing Absorption, Whiplash & Active Ragdoll:** Hip drop + bilateral `Thigh`/`Shin` knee-flex springs on landings, acceleration & dash torso leans, head look-at tracking, directional upper-body/neck whiplash on high impacts, limb flailing during juggle/KO knockdowns, and live 3D bone-socket (`Hand.R` / `Foot.R`) strike spark emission.
  - **Decoupled 60 Hz Physics & Street Fighter Combat:** Sub-frame render interpolation, compound capsule colliders, surface-aware friction (`concrete`, `wood`, `grass`, `gravel`), **3D Hadouken/Energy Orbs (`H` or `↓→J`) with projectile clashes**, **Close Throw (`Forward + J` up close vs blockers)**, `WALL SLAM! +5`, dynamic crates/cones, and **First to 3 Round Wins (`2:30` / `240 HP`)**.
- **Interactive Video Loading Intro:** Fullscreen interactive video intro (`loading_intro.mp4`) with live asset progress bar, unmute/play/pause/timeline scrubbing controls, author link, and instant **Enter Shadow Arena** transition.
- **Draco Realistic DATM Environment & Spatial HRTF Audio:** Multi-file Draco-compressed `.glb` environment kit (`public/assets/env/`), procedural HDR `PMREMGenerator` IBL, atmospheric sky shader, wind foliage, LODs, multi-bus HRTF spatial audio, surface footsteps, and 1v1 WebRTC Room ID + local WS multiplayer.

---

## Quick Start

```bash
npm install
npm run dev
```

- Open `http://localhost:5173/` (or deploy `dist/` directly to Netlify).

---

## Controls

| Action | PC Keyboard | Mobile Touch |
| :--- | :--- | :--- |
| **Move Left / Right** | `A` / `D` or `Left` / `Right` | Left Virtual Stick |
| **Dash** | Double-tap `A`/`D` or `Left`/`Right` | Double-flick Stick Left/Right |
| **Crouch / Duck** | `S` / `Down Arrow` | Hold Stick Down |
| **Jump** | `W` / `Up Arrow` / `Space` | `JUMP` button or Flick Stick Up |
| **Punch / Uppercut / Throw** | `J` (`S+J` Uppercut · `Forward+J` Close Throw) | `PUNCH` button |
| **Kick / Low Sweep / Jump Kick** | `K` (`S+K` Sweep · Air `K` Jump Kick) | `KICK` button |
| **3D Energy Blast (Hadouken)** | `H` / `U` / `I` (or `↓ → J`) | Stick `↓ →` + `PUNCH` |
| **Shadow Special (50%+)** | `L` / `C` / `E` | `SHADOW` button |
| **Block** | Hold `F` / `Shift` (or Hold Back vs attacks) | Hold `BLOCK` button |
| **Fullscreen / Pause Menu** | `Esc` (Fullscreen) · `P` (Menu) | Top HUD `Full` / `Land` / `Menu` |
