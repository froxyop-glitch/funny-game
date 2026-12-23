# DATM Street Fighter 2D — Arcade Edition

A cross-platform **2D Street Fighter–style arcade fighting game** starring **Naruto Uzumaki**, **Itachi Uchiha**, **Zyrethia (The Onyx Ghostblade)**, and **Victor Von Doom** inside the **DATM Campus Gate Dojo**—with **1v1 VS CPU**, a **4-Stage Arcade Ladder**, **1v1 Online Room ID Multiplayer**, **PC Fullscreen (`Esc`)**, and **Mobile Landscape View Mode**.

**Author:** [Subhadip Sengupta](https://github.com/froxyop-glitch)

![DATM Street Fighter 2D](docs/screenshots/arena-pc.png)

## Screenshots

| Street Fighter 2D Lobby | Night CRT Dojo Style | Mobile 6-Button Arcade Pad |
| :---: | :---: | :---: |
| ![Street Fighter Lobby](docs/screenshots/lobby.png) | ![Night CRT Mode](docs/screenshots/arena-shadow.png) | ![Mobile Touch Controls](docs/screenshots/arena-mobile.png) |

---

## Features

- **Playable 2D Arcade Fighters (Articulated Sprites & Keyframe Moves):**
  - **Naruto Uzumaki** — agile rushdown, rising Shoryuken uppercut, Rasengan Hadouken, and Super Wave.
  - **Itachi Uchiha** — zoning specialist with crimson Katon fireballs, long roundhouse kick, and Amaterasu Super.
  - **Zyrethia** — fastest dash & walk speed, onyx Sonic Crescent projectile, and swift combos.
  - **Victor Von Doom** — heavy-hitting juggernaut with top punch/throw damage and Latverian Photon Shot.
- **Authentic Street Fighter Mechanics:**
  - **Full Move Set:** Jab/Straight (`J`), Rising Dragon Uppercut (`S + J`), Roundhouse Kick (`K`), Crouching Sweep Knockdown (`S + K`), Overhead Jump Kick (`Air + K`), Hadouken Fireball (`H`/`U` or quarter-circle `↓ → J`), Close Throw (`Forward + J`), Hold Back to Block (with high/low sweep & overhead mixups), Fireball Clashes, Hit-Stop impact freeze frames, Counter Hit bonuses, and Super Combo freeze-flash blasts (`L` at 50%+ meter).
  - **Match Format:** First to **3 round wins** (`○ ○ ○`), **`2:30`** (`150s`) per round, `240` HP per fighter, plus **4-Stage Arcade Tournament Ladder** and **1v1 Online Room ID Multiplayer** (PeerJS WebRTC P2P + local `/ws` relay).
- **Smooth 60–144+ Hz 2D Engine:** Fixed `1/60s` deterministic combat physics with sub-frame render interpolation, pooled Hadouken/spark/popup objects, cached HUD updates, and toggleable **2D Arcade Sunset** / **Night CRT Dojo** styles.
- **Interactive Video Intro & Spatial Audio:** Fullscreen `loading_intro.mp4` with play/pause/mute/seek controls, `sfx_start.mp3` & `sfx_win.mp3`, multi-bus Web Audio spatial SFX (fireballs, Super flash chime, hits, blocks, clashes, footsteps), PC `Esc` fullscreen, and mobile portrait-to-landscape view mode.

---

## Quick Start

```bash
npm install
npm run dev
```

- Open `http://localhost:5173/` (or deploy `dist/` to Netlify).

---

## Controls

| Action | PC Keyboard | Mobile Touch |
| :--- | :--- | :--- |
| **Walk / Hold Back to Block** | `A` / `D` or `Left` / `Right` | Virtual Arcade Stick |
| **Dash / Backdash** | Double-tap `A` / `D` | Double-flick Stick |
| **Crouch / Guard Low** | `S` / `Down Arrow` | Stick Down |
| **Jump** | `Space` / `W` / `Up Arrow` | `JUMP` button or Flick Stick Up |
| **Punch / Rising Uppercut** | `J` (`S + J` Uppercut) | `PUNCH` button |
| **Kick / Low Sweep / Jump Kick** | `K` (`S + K` Sweep, Air `K` Overhead) | `KICK` button |
| **Hadouken Fireball** | `H` / `U` / `I` (or `↓ → J`) | `BLAST` button |
| **Super Combo (50%+)** | `L` / `C` / `E` | `SUPER` button |
| **Explicit Block / Close Throw** | `F` / `Shift` · `Forward + J` close | `BLOCK` button |
| **Fullscreen / Menu** | `Esc` (Fullscreen) · `P` (Menu) | Top HUD `Full` / `Land` / `Menu` |
