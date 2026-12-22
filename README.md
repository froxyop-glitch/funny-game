# Shadow Arena: Naruto vs Itachi (3D DATM Gate)

A cross-platform **2.5D Shadow Fight–inspired 3D fighting game** featuring **Naruto Uzumaki** vs **Itachi Uchiha** inside a 3D recreation of the **DATM Campus Gate** arena—with **Solo vs AI** (Genin / Jonin / Shadow Kage) and **1v1 Same-Wi-Fi Multiplayer** across PC and mobile browsers.

![Naruto vs Itachi at DATM Gate](docs/screenshots/arena-pc.png)

## Screenshots

| Shinobi Shadow Lobby | Shadow Silhouette Mode | Mobile Touch Controls |
| :---: | :---: | :---: |
| ![Shadow Lobby](docs/screenshots/lobby.png) | ![Shadow Silhouette](docs/screenshots/arena-shadow.png) | ![Mobile Controls](docs/screenshots/arena-mobile.png) |

---

## Features

- **Playable Rigged Shinobi Heroes:**
  - **Naruto Uzumaki** (`char_naruto.glb`) — agile movement, rapid dashes, rising uppercuts, and Rasengan Shadow Surge.
  - **Itachi Uchiha** (`char_itachi.glb`) — extended kicks, crouching low sweeps, and Amaterasu Shadow Surge.
  - 17 combat & locomotion clips per hero (`FightIdle`, `Walk`, `Run`, `Dash`, `Jump`, `JumpKick`, `Crouch`, `LowKick`, `Punch`, `Uppercut`, `Kick`, `Special`, `Block`, `Hit`, `KO`, `Victory`, `Idle`).
- **3D DATM Campus Gate Mat (`datm_arena.glb`):** Checkered entrance apron, open blue/white/gold picket gates, brown/yellow/blue walls, green corrugated upper fascia, red `DATM` security booth, 3-story campus facade, pine trees, and interactive arena cones that react to **Wall Slams**.
- **Shadow Fight Style & Combat Depth:**
  - Switch live between **3D Heroes** and **Shadow Silhouette Mode** (`Style` toggle in Lobby, HUD, or Pause Menu).
  - Directional combat: **Double-Tap Dash**, **Crouch Ducking** (ducks high punches), **Low Sweeps** (`S + K`), **Uppercuts** (`S + J`), **Jumping Kicks**, **Simultaneous Fist Clashes**, **Wall Slams**, **Shadow Slow-Mo K.O.**, and **50%+ Shadow Surge Specials**.
- **Streamlined Solo & 1v1 Wi-Fi Mode:** Fight AI solo or host/join a 1v1 room over your local Wi-Fi using built-in RFC 6455 WebSockets (`/ws`) with Open Rooms discovery and `?room=CODE` links.
- **Audio Engine:** Looping background soundtrack (`bgm.mp3` with HTTP `206` range streaming) with **Music: ON / OFF** (`M` hotkey or HUD/Lobby button) + independent **Fight SFX: ON / OFF**.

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
| **Toggle Music** | `M` | HUD `Music: ON/OFF` |
