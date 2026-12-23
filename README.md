# DATM Contra 2D — Run & Gun Warzone

A cross-platform **2D Contra-style Run & Gun arcade game** featuring custom 2D arcade sprites of **Naruto Uzumaki**, **Itachi Uchiha**, **Zyrethia (The Onyx Ghostblade)**, and **Victor Von Doom** across the **DATM Gate warzone**—supporting **Side-Scrolling Campaign (Solo or 2P Online Co-op)**, **1v1 Contra Gunfight Arena (vs AI or Online Room ID)**, **PC Fullscreen (`Esc`)**, and **Mobile Landscape View Mode**.

**Author:** [Subhadip Sengupta](https://github.com/froxyop-glitch)

![DATM Contra 2D Campaign](docs/screenshots/arena-pc.png)

## Screenshots

| Contra 2D Lobby | Retro 8-Bit CRT Mode | Mobile Touch Controls |
| :---: | :---: | :---: |
| ![Contra Lobby](docs/screenshots/lobby.png) | ![Retro 8-Bit CRT](docs/screenshots/arena-shadow.png) | ![Mobile Controls](docs/screenshots/arena-mobile.png) |

---

## Features

- **Two Complete 2D Contra Game Modes:**
  - **Contra Campaign (Solo or 2P Co-op via Room ID):** Side-scrolling multi-zone assault across the Jungle Perimeter, exploding river bridge, DATM Steel Gateyard, defense bunker catwalks, and Cyber Core Fortress culminating in the **Mecha-DATM Core Boss** (twin autocannons + shielded weak-point reactor).
  - **1v1 Contra Gunfight Arena (vs AI or Room ID):** Multi-tier platform arena at the DATM Gate featuring drop-through catwalks, destructible crates, flying weapon drones, best-of-**3 round wins** (`2:30` / `240` HP), and smart 8-way AI (`Genin`, `Jonin`, `Shadow Kage`).
- **Playable 2D Commando Heroes:**
  - **Naruto Uzumaki** — agile sprint & high somersault jump + Rasengan Surge Volley.
  - **Itachi Uchiha** — Akatsuki trench-coat commando + Amaterasu Shadow Barrage.
  - **Zyrethia** — fast cyber-blade striker with `+16%` fire cadence + Phantom Edge Surge.
  - **Victor Von Doom** — armored juggernaut starting with `+1` extra campaign life & `+25` duel HP + Doom Photon Wave.
- **Authentic Contra Arsenal & Mechanics:**
  - Full **8-direction aiming** (`W` up, diagonals, prone low-shot `S`, air spin-jump down-shot), **Aim Lock** (`F` / `Shift`), and **Drop-Through One-Way Platforms** (`S + Space`).
  - Winged weapon capsules & pickups: **`N`** Pulse Rifle, **`S`** 5-Way Spread Gun, **`L`** Piercing Laser, **`M`** Heavy Machine Gun, **`F`** Spinning Flame Spiral, **`R`** Rapid Fire, and **`B`** Barrier Shield.
- **Smooth 60–144+ Hz Performance on Every Device:** Fixed 60 Hz deterministic physics accumulator with sub-frame render interpolation, pre-allocated object pools (bullets, sparks, explosions), cached DOM HUD updates, and toggleable **2D Arcade HD** / **Retro 8-Bit CRT** visual modes.
- **Interactive Video Intro & Spatial Contra Audio:** Fullscreen `loading_intro.mp4` with play/pause/mute/seek controls, procedural Web Audio gunshots, multi-ring explosions, pickup arpeggios, surface footsteps, boss warning sirens, plus `sfx_start.mp3` & `sfx_win.mp3`.
- **Online Room ID Multiplayer (Co-op & 1v1):** Create or join a **Room ID** across any network (WebRTC PeerJS P2P or local Node WebSocket fallback), toggle **2P Co-op Campaign** vs **1v1 Gunfight Duel**, or share a `?room=ID` quick-join link.

---

## Quick Start

```bash
npm install
npm run dev
```

- Open `http://localhost:5173/` (or deploy `dist/` to Netlify).
- Pick a hero and start **Contra Campaign**, **1v1 Gunfight · AI**, or open **Online · Room ID** for **2P Co-op** or **1v1 Duel**.

---

## Controls

| Action | PC Keyboard | Mobile Touch |
| :--- | :--- | :--- |
| **Run Left / Right** | `A` / `D` or `Left` / `Right` | 8-Way Left Stick |
| **Aim Up / Diagonals** | `W` / `Up Arrow` (+ `A`/`D`) | Tilt Stick Up / Diagonal |
| **Prone / Duck Low** | `S` / `Down Arrow` | Hold Stick Down |
| **Drop Through Platform** | `S + Space` (or `S + K`) | Stick Down + `JUMP` |
| **Jump (Somersault)** | `Space` / `K` / `X` | `JUMP` button |
| **Shoot (Hold Auto-Fire)** | `J` / `Z` / `Enter` | Hold `FIRE` button |
| **Aim Lock (Hold Stance)** | `F` / `Shift` / `V` | Hold `LOCK` button |
| **Shadow Surge (50%+)** | `L` / `C` / `E` | `SURGE` button |
| **Fullscreen / Pause Menu** | `Esc` (Fullscreen) · `P` (Menu) | Top HUD `Full` / `Land` / `Menu` |
