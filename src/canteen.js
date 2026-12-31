// Eating at a canteen is the only way to get health back. You pay with the money left on the ID cards you carry.
import { sound } from './audio.js';

const HEALS = { drink: 15, snack: 35, meal: 60 };
const REACH = 7; // metres from a canteen at which you can order

/** `pause` and `resume` stop and restart the game around the menu. */
export function createCanteen({ canteens, player, story, message, clock, pause, resume, shut }) {
  const panel = document.getElementById('shop');
  let at = null;
  const near = () => canteens.find(c => Math.hypot(c.x - player.x, c.y - player.y) < (c.reach || REACH) && Math.abs(player.h - (c.h || 0)) < 1.8);
  const gone = item => at.once && story.sold(`${at.n}: ${item.name}`); // a one-time counter has one of each
  // what is on the counter at this hour
  const menu = c => c.menu || c.hours?.find(h => clock.time * 24 >= h.from && clock.time * 24 < h.to)?.menu || [];
  const time = h => `${Math.floor(h) % 12 || 12}:${String(Math.round(h % 1 * 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  const timings = c => c.hours.map(h => `${time(h.from)} – ${time(h.to)}`).join('\n');
  function draw() {
    const items = menu(at);
    panel.querySelector('h2').textContent = at.n;
    panel.querySelector('p').textContent = (story.knowsCards ? `₹${story.money} on your ID cards · ` : 'You have no ID card · ') + `health ${Math.ceil(player.hp)}`;
    panel.querySelector('ol').replaceChildren(...items.map((item, i) => {
      const row = document.createElement('li'), button = document.createElement('button');
      button.textContent = `${i + 1}. ${item.name} · ` + (gone(item) ? 'sold out' : `₹${item.price} · +${HEALS[item.kind]} health`);
      button.disabled = gone(item) || (!story.mealDue && (story.money < item.price || player.hp >= 100));
      button.onclick = () => buy(i);
      row.append(button);
      return row;
    }));
    if (!items.length) panel.querySelector('p').textContent = at.hours ? `Closed. Open:\n${timings(at)}` : 'Closed at this hour.';
  }
  function buy(i) {
    const item = at && menu(at)[i];
    if (!item) return;
    if (gone(item)) return message('There is none left');
    // the meal you came for after clearing the place is never refused: if you cannot pay, it is on the house
    if (player.hp >= 100 && !story.mealDue) return message('You are not hungry');
    const free = story.mealDue && story.money < item.price;
    if (!free && !story.spend(item.price)) return message(story.knowsCards ? 'Not enough money on your ID cards' : 'You cannot pay: you have no ID card');
    player.hp = Math.min(100, player.hp + HEALS[item.kind]);
    sound('step'); message(`${item.name}${free ? ', on the house' : ''}: health ${Math.ceil(player.hp)}`);
    const due = story.mealDue;
    story.ate(at.once ? `${at.n}: ${item.name}` : null);
    if (due && !story.mealDue) return close(); // that was the meal: what happens next will not wait
    if (at) draw(); // now showing it as sold
  }
  function close() { if (!at) return; at = null; panel.hidden = true; resume(); }
  panel.querySelector('.leave').onclick = close;
  return {
    get open() { return !!at; },
    prompt: () => { const c = near(); return c ? `Press E to eat at ${c.n}` : ''; },
    enter() { const c = near(); if (!c) return; const why = shut(c); if (why) return message(why); at = c; pause(); panel.hidden = false; draw(); },
    close,
    /** A key pressed while the menu is up. */
    key(code) {
      if (code === 'KeyE' || code === 'Escape') return close();
      if (/^(Digit|Numpad)[1-9]$/.test(code)) buy(+code.slice(-1) - 1);
    },
  };
}
