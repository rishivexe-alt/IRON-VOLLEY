# IRON VOLLEY

A seven-a-side pixel soccer game, and the sister game to [IRON HAVOC](https://github.com/rishivexe-alt/IRON-HAVOC).

**[Play it in your browser](https://rishivexe-alt.github.io/IRON-VOLLEY/)**, or open `index.html` from a copy of this folder: there is nothing to install or build.

## Playing

| | Keyboard | Gamepad |
| --- | --- | --- |
| Move / sprint | WASD or arrows / Shift | Left stick / RT |
| Pass | Space | A |
| Shoot (hold for power, up or down for a corner) | K | B |
| Lob or cross | L | Y |
| Skill turn, or slide tackle without the ball | X | RB |
| Switch player | Q or E | LB |
| Pause, mute, full screen | Esc, M, F | Start |

Mouse: click to pass, hold to shoot, right-click for a skill turn or slide. Touch: left thumb moves, buttons do the rest.

**The volley.** When the ball is on its way to you, press Shoot as the ring turns gold.

Modes: Iron Cup (16 teams, upgrades), quick match, penalty shootout and practice. Progress is saved in the browser.

## Code

Plain scripts sharing one global, `QS`, loaded in this order:

| File | Job |
| --- | --- |
| `js/core.js` | Pitch size, physics constants, teams, weather, difficulty, formations |
| `js/sim.js` | The match: movement, ball, passing, tackling, keepers, AI, rules. No DOM, fixed 60 steps a second |
| `js/cup.js` | Penalties, shootouts and the cup. No DOM |
| `js/sprites.js`, `scene.js`, `fx.js`, `render.js` | Players, stadium, particles, camera and lighting |
| `js/audio.js`, `input.js`, `ui.js`, `main.js` | Sound, controls, menus and game flow |

Balance lives in `QS.DIFFS`, `QS.PHYS` and `QS.ratings` in `core.js`.

## Tests

```
node tests/matches.mjs 12 5 5
node tests/cup.mjs
```

`tests/controls.js`, `tests/drills.js` and `tests/soak.js` run in the page. Load one from the browser console, then call `controlsTest()`, `drillsTest()` or `soak(5)`.
