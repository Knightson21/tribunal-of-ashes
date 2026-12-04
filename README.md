# Tribunal of Ashes — Fire Emblem Turbo

A fast-paced 2D tactical RPG prototype built with HTML5 Canvas, modular JavaScript, and a dark-warm volcanic tactical UI (`#171717`, `#FFF9F0`, `#087653`, `#F28C28`, `#C5A45D`).

## Play Offline on Windows (`.exe` — 100% Tanpa Server)

1. Download **`dist/Tribunal-of-Ashes.exe`** (or from the **Releases** tab) — a single ~2 MB standalone offline Windows executable with the entire game embedded inside (**zero HTTP server, zero TCP ports, zero internet required**).
2. Double-click **`Tribunal-of-Ashes.exe`** — it extracts the embedded offline build to `%LOCALAPPDATA%\TribunalOfAshes\Tribunal-of-Ashes.html` and launches a clean standalone desktop window directly via `file://`.
3. Progress (16 villagers, class assignments, Candidate Charisma scores, and current battle turn) auto-saves locally on your PC.

> Alternative: Double-click `dist/Tribunal-of-Ashes-Offline.html` directly in Microsoft Edge, Chrome, Firefox, or Brave (100% offline, no server).

## Core Features

- **16 Villagers & 4 Candidate Leaders** (*Raka Senjaya*, *Nadia Kirana*, *Bima Darmawan*, *Sari Wulandari*) each with a distinct passive aura (`+ATK/+CRIT`, `+MOV/+AVO`, `+DEF/+Regen`, `-Skill CD/+Skill Power`) and live **Charisma Race** standings.
- **Mandatory Class Assignment ("Free choice, every class must be filled")**: Pre-battle Council Draft requiring all **8 Core Classes** (`Vanguard`, `Blademaster`, `Ranger`, `Pyromancer`, `Warden`, `Strider`, `Mender`, `Tactician`) to hold exactly **2 villagers each** (16 total), plus squad alignment and 1-click **Quick Start · Auto-Assign**.
- **Fast-Paced ("Turbo") Tactical Combat**: Compact `10×8` grid with Plains, Cinder Grove (cover), High Ground ridges (`+1` ranged reach), Basalt Pillars (knockback crash damage), Sacred Shrines, and Smoldering Ash hazards.
- **3 Playable Stages & Ashfall Overtime**: *Border Raid* (6 turns), *Shrine Defense* (7 turns), and *Final Trial: The Ashen Caldera* (8 turns) with Overtime escalation when turn limits expire.
- **Chieftain Coronation Ending**: Tracks `READY`, `INJURED`, and `FALLEN` villagers across stages and crowns the highest-Charisma Candidate Leader with tailored village fate narratives and a 16-villager Honor Roll.

## Project Structure

```text
tribunal-of-ashes/
├── index.html
├── styles/main.css
├── js/
│   ├── data/rosterAndClasses.js
│   ├── data/stages.js
│   ├── state/gameState.js
│   ├── engine/tacticalEngine.js
│   ├── engine/canvasRenderer.js
│   ├── ui/draftModal.js
│   ├── ui/hud.js
│   ├── ui/coronationModal.js
│   └── main.js
├── scripts/build-offline.mjs
├── cmd/launcher/
│   ├── go.mod
│   └── main.go
└── dist/
    ├── Tribunal-of-Ashes.exe
    └── Tribunal-of-Ashes-Offline.html
```

## Build from Source

```bash
# 1. Bundle standalone offline HTML
node scripts/build-offline.mjs

# 2. Cross-compile standalone Windows .exe (no console window)
cd cmd/launcher
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H windowsgui" -o ../../dist/Tribunal-of-Ashes.exe .
```
