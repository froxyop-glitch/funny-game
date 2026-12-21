# Edo Duelists 3D — PC & Mobile Wi-Fi Fighting Arena

A cross-platform **3D arena fighting game** built with **Blender 5.3** (54-bone rigged characters + Edo Machiya street stage exported to glTF 2.0) and **Three.js + WebGL**, playable over the **same Wi-Fi network** across PC and mobile browsers—plus **1P vs CPU AI** and **Local 2P** modes.

![PC Combat Arena](docs/screenshots/arena-pc.png)

## Screenshots

| Wi-Fi LAN Lobby & Fighter Select | Mobile Touch Fighting Controls |
| :---: | :---: |
| ![Wi-Fi LAN Lobby](docs/screenshots/lobby.png) | ![Mobile Combat View](docs/screenshots/arena-mobile.png) |

---

## Features

- **Same-Wi-Fi LAN Multiplayer (`/ws`):** Pure Node.js RFC 6455 WebSocket server with zero native binary dependencies. Host a room with a 4-letter code, share a `?room=CODE` invite link, or join directly from the **Open Rooms** list on any phone/PC on the same Wi-Fi.
- **Two 54-Bone Rigged 3D Fighters:** **Officer (Black Puffer)** (`char_1_puffer.glb`) and **Magistrate (Blue Vest)** (`char_2_nehru_vest.glb`), exported with 13 skeletal animation clips (`FightIdle`, `Punch`, `Kick`, `Special`, `Block`, `Hit`, `KO`, `Victory`, `Idle`, `Walk`, `Run`, `Jump`, `Wave`). Mirror matches are supported.
- **Arcade Combat System:** Best-of-3 rounds, 99s timer, health & Super meters (`50%+` unleashes a lunge **Special**), directional guard mitigation, hitstop impact freeze, camera shake, 3D spark bursts, and combo tracking.
- **Background Music On/Off + Fighting SFX:** Integrated looping background track (`bgm.mp3` served with HTTP `206` byte-range streaming) with independent **Music: ON / OFF** and **Fight SFX: ON / OFF** toggles across Lobby, live Match HUD, Pause Menu, and the **`M`** keyboard shortcut, paired with layered Web Audio combat SFX (`Punch`, `Kick`, `Special`, `Block`, `Combo`, `Round Start`, `FIGHT!`, `KO`, `Victory`).

---

## Quick Start

```bash
npm install
npm run dev
```

Or build and start separately:

```bash
npm run build
npm start
```

- **PC:** Open `http://localhost:5173/`
- **Mobile / Other Devices on Same Wi-Fi:** Open the LAN URL printed in the terminal (and displayed inside the Lobby), e.g. `http://192.168.x.x:5173/`.

---

## Controls

### PC Keyboard

| Action | 1P / Solo / Wi-Fi | Local 2P — Player 2 |
| :--- | :--- | :--- |
| **Move / Sidestep** | `WASD` or `Arrow Keys` | `Arrow Keys` |
| **Punch** | `J` / `Z` | `U` / `Numpad 1` |
| **Kick** | `K` / `X` | `I` / `Numpad 2` |
| **Special (50%+ Super)** | `L` / `C` / `E` | `O` / `Numpad 3` |
| **Block (Hold)** | `Shift` / `F` / `V` | `Right Shift` / `.` |
| **Jump** | `Space` | `Enter` / `/` / `Numpad 0` |
| **Music On/Off** | `M` | `M` |
| **Pause / Menu** | `Esc` / `P` | `Esc` / `P` |

### Mobile Touch Controls
- **Left thumb:** Virtual analog stick for advancing, retreating, and sidestepping.
- **Right thumb:** `PUNCH`, `KICK`, `SPECIAL`, `BLOCK` (hold), and `JUMP` touch buttons.

---

## Project Structure

- `server.js` — Static file server (`Range` HTTP `206` support), `/api/lan-info`, and built-in RFC 6455 WebSocket room matchmaking & combat relay.
- `build.mjs` — Dependency-free static bundler copying `public/`, Three.js ES modules, `index.html`, and `src/` into `dist/`.
- `src/game.js` — Three.js 3D arena fighting engine, hitboxes, CPU AI, dynamic 3/4 & side-curb cameras, and LAN state sync.
- `src/net.js` — WebSocket LAN room client & ping tracker.
- `src/controls.js` — Keyboard + multi-touch joystick & fight-pad controller.
- `src/sound.js` — Looping BGM controller (`Music: ON/OFF`) + procedural Web Audio combat SFX synthesizer.
- `public/assets/` — Exported glTF 2.0 character & street stage GLBs, `scene_layout.json`, and `bgm.mp3`.
