// The cameras go off: the wall in the CCTV room dies screen by screen, then the Locator shows where to go next.
import { sound } from './audio.js';

const FIRST = 1.1, GAP = 0.19, ROOM = 4.6; // when the first screen goes, the gap between screens, and when the room is left
const ZOOM = 3.2, FLIGHT = 2.4, STAY = 7.5; // STAY: when the map puts itself away            // how close the map ends up on the lab, and how long it takes to get there

export function createBlackout({ cctv, locator, you, story, chart, drawMap, showMap, began, ended }) {
  const $ = id => document.getElementById(id);
  let phase = null, t = 0, dead = 0, from = null;

  const say = text => { $('caption').textContent = text; $('caption').hidden = !text; };

  function plan() {
    const lab = story.lab, parts = story.recipe, short = parts.filter(p => p.have < p.need);
    $('plan-parts').replaceChildren(...parts.map(p => {
      const li = document.createElement('li');
      li.className = p.have >= p.need ? 'got' : '';
      li.textContent = `${p.have >= p.need ? '✔' : '✘'} ${p.name}: ${Math.min(p.have, p.need)} of ${p.need}`;
      return li;
    }));
    $('plan-text').textContent = short.length ? 'Find the rest in dustbins and from broken bots, then build it.' : 'You have collected every part. Go and build it.';
    return lab;
  }

  function open() {
    say('');
    cctv.cut(null); // from here the screens stay dead because the cameras are off
    phase = 'take';
    locator.take(() => {
      const lab = plan();
      phase = 'map'; t = 0;
      $('locator').classList.add('planning'); $('plan').hidden = false;
      showMap();
      from = { x: chart.x, y: chart.y };
      mark(lab);
      sound('found');
    });
  }

  // a pulsing ring round the lab, with a dashed line to it from where you stand
  function mark(lab) {
    const c = $('locator-map'), g = c.getContext('2d');
    const at = p => [(p.x - chart.x) * chart.scale + c.width / 2, (chart.y - p.y) * chart.scale + c.height / 2];
    const [x, y] = at(lab), pulse = (t % 1.2) / 1.2;
    g.save();
    g.setLineDash([9, 7]); g.lineDashOffset = -t * 30; g.strokeStyle = '#ffd23f'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(...at(story.you)); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
    for (const [r, a] of [[14 + pulse * 36, 1 - pulse], [14, 1]]) { g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
    g.globalAlpha = 1; g.font = '800 17px system-ui'; g.textAlign = 'center';
    g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeText('3D PRINTING LAB · B3-102', x, y - 58); g.fillStyle = '#ffd23f'; g.fillText('3D PRINTING LAB · B3-102', x, y - 58);
    g.restore();
  }

  function close() {
    if (!phase) return;
    phase = null; say('');
    cctv.cut(null);
    you.visible = true;
    $('locator').classList.remove('planning'); $('plan').hidden = true; $('locator').hidden = true;
    ended();
  }
  return {
    get phase() { return phase; },
    start() {
      phase = 'room'; t = 0; dead = 0;
      cctv.cut(0);
      began();
      say('Shutting down the cameras…');
      sound('shutdown');
    },
    /** Skips the dying wall and goes straight to the map. */
    skip() { if (phase === 'room') open(); },
    close,
    /** Every frame, after the usual camera has been placed. */
    update(dt, camera) {
      if (!phase) return;
      t += dt;
      if (phase === 'room') {
        you.visible = false;
        cctv.film(camera, t / ROOM);
        const want = Math.max(0, Math.min(cctv.screens, Math.floor((t - FIRST) / GAP) + 1));
        if (want > dead) { dead = want; cctv.cut(dead); sound('screenoff'); }
        if (dead === cctv.screens) say('NO SIGNAL · The bots are blind');
        if (t > ROOM) open();
      } else if (phase === 'map') {
        const k = Math.min(1, t / FLIGHT), e = k * k * (3 - 2 * k), lab = story.lab;
        chart.zoom = 1 + (ZOOM - 1) * e;
        chart.x = from.x + (lab.x - from.x) * e; chart.y = from.y + (lab.y - from.y) * e;
        drawMap(); mark(lab);
        if (t > STAY) close();
      }
    },
  };
}
