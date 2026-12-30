# Bot Invasion: The IIIT Rescue

A three.js game on a map of the IIIT Hyderabad campus. Unofficial, not made or endorsed by the institute.

Bots have taken over the campus, the dogs are locked up and the students are missing. You are a fresher who has not registered yet. Find Blue Locus Robotics in CIE and take it from there. Stage 1 (prologue and the first missions) is playable.

**Play:** <https://imradhe.github.io/Bot-Invasion/>

## Run

It needs a local server (and internet for three.js):

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Controls

Mouse looks around, WASD / arrows move, Shift sprints, Space jumps, C crouches, Q dodges, F uses and opens or closes doors, left click swings, right click aims, L opens the locator, V changes camera distance, Esc pauses, M mutes.

## Art

Characters and weapons are from Kenney's [Mini Characters](https://kenney.nl/assets/mini-characters) (CC0), in `assets/characters/`. The Blue Locus Robotics logo and brochure in `assets/blue-locus/` are made for the game; the company is fictional.

## Credits

The map is built by `tools/mkmap.py`. The ground mask `assets/ground.webp` is from the reference project. Map data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright), trimmed from [jupist/iiith3d](https://github.com/jupist/iiith3d). Rendering: [three.js](https://threejs.org) (MIT).

## Editing the map

```bash
python3 tools/editor_server.py
```

Then open <http://127.0.0.1:8765/editor.html>. Draw the campus boundary, edit buildings, roads, places and names, and press **Save to game**. Each save keeps the previous map in `backups/`. Commit `map.js` to publish.

## The campus

The 3D campus (`vendor/iiith3d`, `data/`, and the generated `src/campus.js`) is from [jupist/iiith3d](https://github.com/jupist/iiith3d); see its CREDITS.md for sources and photo licences. It has no licence of its own, so ask its author before redistributing. `map.js` now only supplies the radar, game places and boundary; editing its buildings or roads does not change the 3D world.
