# emberpost-skies

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/k1raru/emberpost-skies/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/k1raru/emberpost-skies/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Emberpost Skies is a dawn mail flight over the Gullrock archipelago. Fly the
little orange post plane through gold beacon rings on three sorties — a harbour
circuit, a low valley run, and a gale over the lighthouse — then land her back
on the home strip. Throttle and turn discipline matter: climbing and banking
spend speed, the wing stalls if you get slow, fuel burns, and a heavy arrival
bends the airframe. Chase and cockpit views, lit instruments (compass, speed
and altitude tapes, gauges, minimap), wind gusts, and engine-and-wind sound
made from oscillators. Plain canvas, no libraries, no network: every file the
game loads is under `game/`.

Controls: W/S throttle, arrow keys or A/D for stick and bank (pull ↓ to climb),
mouse for gentle steering, C swaps chase/cockpit, P pauses, R restarts.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. `main.ts` hands the game
in: it copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`)
and writes the dossier with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?ref=g7dnvnq2&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
