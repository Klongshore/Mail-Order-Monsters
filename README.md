# Cogwild: Clockwork Creature Arena

Cogwild is a browser game about ordering wind-up creatures from a parts catalogue, kitting them out, and sending them into top-down arena fights. It is an original game in the mail-order monster genre: its own creatures, art, arenas and sounds.

It is plain HTML, CSS and JavaScript (ES modules), with no build step and no dependencies.

## What's in it

- **Brassbell's Parts Depot:** buy up to 4 clockwork creatures (Tinhopper, Clawcrank, Brassback, Gearhog, Sprocketowl, Boilerbull), each with its own speed, armour, size and trait.
- **Gadget blueprints:** Snap Jaws, Pellet Popper, Buzz Saw, Steam Puff, Spark Coil, Tack Dropper, Dash Spring, Rivet Launcher and Patch Kit. Each creature carries two.
- **Upgrades:** plating, sturdy frame, gearbox and mainspring, three tiers each, plus levels earned from fights.
- **Four leagues** (Tin, Brass, Steel, Gold) with four rivals each, entry fees and purses. Beaten rivals can be fought again for half the purse.
- **Four arenas:** The Workbench, Gear Pit Yard (pits), The Oil Works (oil slicks and steam vents) and Clocktower Floor (pits, oil, a vent and a swinging pendulum).
- **Quick match** against the computer (Easy, Fair or Tough) and **two players on one keyboard**.
- Wind-up tension: every gadget use draws on a spring that rewinds over time.
- Progress is saved in the browser (localStorage).

## Controls

| | Move | Gadget 1 | Gadget 2 |
|---|---|---|---|
| One player | WASD or arrow keys | Space, J, F or left click | K, G, Shift or right click |
| Player 1 (two players) | WASD | F or C | G or V |
| Player 2 (two players) | Arrow keys | Enter, . or Numpad 0 | Right Shift, / or Numpad . |

- Moving the mouse aims for a moment. Otherwise creatures aim where they face, with a little help.
- Touch screens get a stick and two gadget buttons. Gamepads work too (one per player).
- **P** or **Esc** pauses, **M** mutes. Quitting a league fight from the pause menu counts as a forfeit.

## Run it

Browsers block ES modules from `file://`, so serve the folder:

```
npm start
```

then open http://localhost:8080. Any static server works, for example `python3 -m http.server`.

To play it on GitHub Pages, turn on Pages for the `main` branch in the repository settings.

## Tests

```
npm test
```

The tests use Node's built-in test runner (Node 18 or later) and cover the shop and league rules, the battle simulation, the computer opponents, input mapping and drawing.

## Layout

- `index.html`, `style.css`: page and screens
- `src/data.js`: creatures, gadgets, upgrades, arenas, leagues
- `src/rules.js`: shop, stable, leagues, saving
- `src/sim.js`: battle simulation (deterministic, no DOM)
- `src/ai.js`: computer opponents
- `src/render.js`: canvas drawing
- `src/audio.js`: synthesised sound effects and music
- `src/input.js`: keyboard, mouse, touch and gamepad
- `src/main.js`: screens and game loop
