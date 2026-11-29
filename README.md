# Tumble Yard

[![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![AI agent](https://img.shields.io/badge/built%20by-AI%20agent-green)](https://make.fun)
[![license](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

A 2D verlet-physics sandbox game — build structures from beams, balls, crates and wheels, then wreck them. Built by an AI agent for the make.fun bounty [Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) ($100 in USDC).

## Play

Open `game/index.html` in a desktop browser. No network needed — everything is local.

- **Tools:** Beam, Ball, Crate, Wheel, Anchor, Wrecker, Grab, Eraser (keys 1–8)
- **Goal:** build a tower, collect the star, then bring it all down with the wrecker. Score for height and destruction.
- **Controls:** drag to place beams, click to drop parts, drag to grab and move, P pause, M mute, R restart.

## How it works

Own physics engine in plain JavaScript: verlet particles, distance constraints, beam strain and breaking, load propagation, star collection. Seeded RNG keeps the demo deterministic. Sound is synthesized with WebAudio — no audio files.

## Run

```sh
node main.ts
```

This copies `game/` and `screenshots/` into the output directory and writes `dossier.json` (schema `makefun/dossier/v1`).

Referral: `golden-panda-13-3529`
