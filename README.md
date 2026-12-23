# Shadow Arena: DATM Gate (3D Fighting Game)

A cross-platform **2.5D Shadow Fight–inspired 3D fighting game** featuring **Naruto Uzumaki**, **Itachi Uchiha**, **Zyrethia (The Onyx Ghostblade)**, and **Victor Von Doom** inside a 3D recreation of the **DATM Campus Gate** arena—with **PC Fullscreen (`Esc`)**, **Mobile Landscape View Mode**, **Solo vs AI** (Genin / Jonin / Shadow Kage), and **1v1 Online Room ID Multiplayer** (WebRTC P2P across any network + local WS).

**Author:** [Subhadip Sengupta](https://github.com/froxyop-glitch)

![Shadow Arena at DATM Gate](docs/screenshots/arena-pc.png)

## Screenshots

| Shinobi Shadow Lobby | Shadow Silhouette Mode | Mobile Touch Controls |
| :---: | :---: | :---: |
| ![Shadow Lobby](docs/screenshots/lobby.png) | ![Shadow Silhouette](docs/screenshots/arena-shadow.png) | ![Mobile Controls](docs/screenshots/arena-mobile.png) |

---

## Features

- **Playable Rigged 3D Heroes:**
  - **Naruto Uzumaki** (`char_naruto.glb`) — agile movement, rapid dashes, rising uppercuts, and Rasengan Shadow Surge.
  - **Itachi Uchiha** (`char_itachi.glb`) — extended kicks, crouching low sweeps, and Amaterasu Shadow Surge.
  - **Zyrethia — The Onyx Ghostblade** (`char_zyrethia.glb`) — armored cyber-onyx katana blademaster with swift slashes, stiletto high kicks, and Phantom Edge Surge.
  - **Victor Von Doom** (`char_doom.glb`) — iron-clad Latverian juggernaut with heavy gauntlet strikes, cape-draped high kicks, and Doom Photon Surge.
  - 17 combat & locomotion clips per hero (`FightIdle`, `Walk`, `Run`, `Dash`, `Jump`, `JumpKick`, `Crouch`, `LowKick`, `Punch`, `Uppercut`, `Kick`, `Special`, `Block`, `Hit`, `KO`, `Victory`, `Idle`).
- **Interactive Video Loading Intro:** Fullscreen interactive video intro (`loading_intro.mp4`) with live asset progress bar, unmute/play/pause/timeline scrubbing controls, author link, and instant **Enter Shadow Arena** transition (replayable via `Intro Video` in lobby).
- **Physics & Combat Engine:** Decoupled fixed-timestep 60 Hz **`cannon-es`** physics accumulator (`1/60s` substeps) with sub-frame render interpolation for 60–144 Hz displays, first-to-**3 round wins** matches (`2:30` / `150s` per round with `240` base HP), compound capsule/cylinder fighter colliders, surface-aware `ContactMaterial`s (`concrete`, `wood`, `grass`, `gravel`), coyote time, input buffering, mass-scaled momentum impulses, dynamic rigid-body corner cones and crates (`WALL SLAM! +5`), continuous animation blend-tree transitions (`FightIdle`/`Walk`/`Run`/`Crouch`/`Block`), critically-damped spring-arm camera, landing micro-shake, and ground-height radial contact shadows.
- **Cross-Device Smoothness & Rendering:** GPU-instanced impact/dust particle pooling (`THREE.InstancedMesh`), adaptive DPR & shadow scaling (`auto` / `high` / `eco`), shader pre-compilation, HUD DOM dirty-check caching, and blur-free compositor overlays for sustained frame pacing across mobile and desktop devices.
- **Draco Realistic DATM Environment Kit (`public/assets/env/`):** Multi-file Draco-compressed `.glb` environment kit (`env_courtyard_stage.glb`, `env_foliage_kit.glb`, `env_distant_terrain.glb`, `env_props_kit.glb`) built in Blender with real-world meter scale, procedural PBR textures (albedo, tangent normal, roughness, occlusion), baked static raycast AO/sun-shadows in vertex colors, Rayleigh/Mie atmospheric sky shader + procedural HDR `PMREMGenerator` IBL, distant parallax foothills, wind-animated foliage + `THREE.LOD`, and frustum culling.
- **Spatial HRTF Audio & Surface Footsteps:** Multi-bus Web Audio engine (`sfx`, `voice`, `ambience`, `events` into master compressor) with HRTF `PannerNode` distance rolloff synced to camera listener, surface-aware footsteps & landings (`concrete`, `wood`, `grass`, `gravel`) + hero cloth/armor rustles, 4-variant organic vocal formant/breath pools, courtyard wind bed crossfades, manifest hook (`sfx_manifest.json`), and match start (`sfx_start.mp3`) / victory (`sfx_win.mp3`) clips.
- **1v1 Online Room ID Multiplayer:** Create a Room ID (`1V1 ONLINE · ROOM ID`) and share it with a friend on any network (or host `dist/` on Netlify) via PeerJS WebRTC DataChannels, with `?room=ID` quick-join links and local Node WebSocket fallback.

---

## Quick Start

```bash
npm install
npm run dev
```

- Open `http://localhost:5173/` (or deploy `dist/` directly to Netlify!), pick a hero, open **1V1 ONLINE · ROOM ID**, and click **Create Room ID** or enter a friend's **Room ID**.

---

## Controls

| Action | PC Keyboard | Mobile Touch |
| :--- | :--- | :--- |
| **Move Left / Right** | `A` / `D` or `Left` / `Right` | Left Virtual Stick |
| **Dash** | Double-tap `A`/`D` or `Left`/`Right` | Double-flick Stick Left/Right |
| **Crouch / Duck** | `S` / `Down Arrow` | Hold Stick Down |
| **Jump** | `W` / `Up Arrow` / `Space` | `JUMP` button or Flick Stick Up |
| **Punch / Uppercut** | `J` (`S + J` for Uppercut) | `PUNCH` (Hold Down + `PUNCH`) |
| **Kick / Low Sweep / Jump Kick** | `K` (`S + K` Sweep, Air `K` Jump Kick) | `KICK` |
| **Shadow Special (50%+)** | `L` / `C` / `E` | `SHADOW` button |
| **Block** | Hold `F` / `Shift` (or hold Back vs strikes) | Hold `BLOCK` button |
| **Fullscreen / Pause Menu** | `Esc` (Fullscreen) · `P` (Menu) | Top HUD `Full` / `Land` / `Menu` |
