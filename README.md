# Campus Pet Rescue

A three.js game on a map of the IIIT Hyderabad campus. Unofficial, not made or endorsed by the institute.

Rogue bots have caged the campus pets. Four zones unlock in order, each with its own mission; when all the pets are home, the Overlord lands.

1. **Canteen lawn:** clear the camp and walk Biscuit home.
2. **Kohli court:** Miso's cage needs 2 batteries.
3. **Football ground:** destroy the relay tower that calls bots.
4. **Guest house:** hold your ground while you hack Peanut's lock.

You start with a stun baton. Search crates and bins, pick up bot parts and craft at the workbench beside the shelter. Scouts rush you, brutes hit hard after a slow wind-up, shooters use buildings as cover, and dodge-rolling avoids all damage. Bots see less at night. Progress saves in your browser.

**Play:** <https://imradhe.github.io/campus-pet-rescue/>

## Run

It needs a local server (and internet for three.js):

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Controls

WASD / arrows walk, Shift runs, Space rolls, click attacks, F uses or searches, 1 / 2 / 3 weapons, R reloads, I inventory, H eats a snack, G throws an EMP, Q / E turn the camera, scroll zooms, P pauses, M mutes.

## Art

Characters and weapons are from Kenney's [Mini Characters](https://kenney.nl/assets/mini-characters) (CC0), in `assets/characters/`. Pets are from [Cube Pets](https://kenney.nl/assets/cube-pets) (CC0), in `assets/pets/`.

## Credits

Map data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright), trimmed from [jupist/iiith3d](https://github.com/jupist/iiith3d). Rendering: [three.js](https://threejs.org) (MIT).
