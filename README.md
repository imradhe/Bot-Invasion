# Campus Pet Rescue

A three.js game on a map of the IIIT Hyderabad campus. Unofficial, not made or endorsed by the institute.

Rogue bots have caged the campus pets. Four zones unlock in order, then the Overlord lands.

1. **Canteen lawn:** clear the camp and walk Biscuit home.
2. **Kohli court:** Miso's cage needs 3 batteries.
3. **Football ground:** destroy the relay tower that calls bots.
4. **Guest house:** hold out while you hack Peanut's lock.

It is meant to be hard. Patrols roam the campus, bots call each other, ammunition runs out and you barely heal on your own. Sneak (C), search dustbins and lab doors for parts (nothing is marked on the map), buy food at the canteens and craft at the workbench beside the shelter.

**Play:** <https://imradhe.github.io/campus-pet-rescue/>

## Run

It needs a local server (and internet for three.js):

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Controls

Mouse looks around, WASD / arrows move, Shift sprints, Space jumps, C crouches, Q dodges, E eats, F does every action (search, buy, free, workbench). Left click attacks, right click aims, 1 / 2 / 3 or the wheel switch weapons, R reloads, G throws an EMP, V changes camera distance, Tab opens stats and inventory, Esc pauses, M mutes.

## Art

Characters and weapons are from Kenney's [Mini Characters](https://kenney.nl/assets/mini-characters) (CC0), in `assets/characters/`. Pets are from [Cube Pets](https://kenney.nl/assets/cube-pets) (CC0), in `assets/pets/`.

## Credits

The map is built by `tools/mkmap.py`. The ground mask `assets/ground.webp` is from the reference project. Map data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright), trimmed from [jupist/iiith3d](https://github.com/jupist/iiith3d). Rendering: [three.js](https://threejs.org) (MIT).

## Editing the map

```bash
python3 tools/editor_server.py
```

Then open <http://127.0.0.1:8765/editor.html>. Draw the campus boundary, edit buildings, roads, places and names, and press **Save to game**. Each save keeps the previous map in `backups/`. Commit `map.js` to publish.

## The campus

The 3D campus (`vendor/iiith3d`, `data/`, and the generated `src/campus.js`) is from [jupist/iiith3d](https://github.com/jupist/iiith3d); see its CREDITS.md for sources and photo licences. It has no licence of its own, so ask its author before redistributing. `map.js` now only supplies the radar, game places and boundary; editing its buildings or roads does not change the 3D world.
