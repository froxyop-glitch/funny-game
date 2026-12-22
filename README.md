# Shadow Arena: DATM Gate (3D Fighting Game)

A cross-platform **2.5D Shadow Fight–inspired 3D fighting game** featuring **Naruto Uzumaki**, **Itachi Uchiha**, **Zyrethia (The Onyx Ghostblade)**, and **Victor Von Doom** inside a 3D recreation of the **DATM Campus Gate** arena—with **Solo vs AI** (Genin / Jonin / Shadow Kage) and **1v1 Same-Wi-Fi Multiplayer** across PC and mobile browsers.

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
- **Physics & Combat Engine:** Smooth acceleration/friction inertia, hang-time jump arcs, Uppercut air-juggle ground bounces, volume-preserving jump/landing squash & recoil tilt, spring-damped cone Wall Slams (`WALL SLAM! +5`), simultaneous fist clashes (`CLASH!`), crouching ducking, and Shadow Slow-Mo K.O.
- **3D DATM Campus Gate Mat (`datm_arena.glb`):** Checkered entrance apron, open blue/white/gold picket gates, brown/yellow/blue walls, green corrugated upper fascia, red `DATM` security booth, 3-story campus facade, pine trees, and reactive boundary cones.
- **AI-Automated Character Sound FX Engine:** Spatialized stereo Web Audio character voice formant synthesizer (tenor kiai/efforts/winces for Naruto, baritone vocals for Itachi, sharp alto/soprano voice for Zyrethia, deep iron-masked bass for Victor Von Doom) paired with dynamic velocity-scaled footsteps, landings, bounces, cloth rustles, clashes, and impact foley (no background music).
- **Streamlined Solo & 1v1 Wi-Fi Mode:** Fight AI solo or host/join a 1v1 room over your local Wi-Fi using built-in RFC 6455 WebSockets (`/ws`) with Open Rooms discovery and `?room=CODE` links.

---

## Quick Start

```bash
npm install
npm run dev
```

- **PC:** Open `http://localhost:5173/`
- **Mobile / Another PC on the same Wi-Fi:** Open `http://<LAN-IP>:5173/` (printed in terminal and shown in the 1v1 Wi-Fi Lobby tab).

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
