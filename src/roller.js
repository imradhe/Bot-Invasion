// The rolling inventory: what you carry goes round like a wheel, the one in the middle described and ready to use.
import { picture } from './inventory.js';
import { keyText } from './keys.js';

const MARKS = { coupon: '🎟️', phone: '📱' }; // the things with no model of their own

/** `list` gives what you carry, `use(kind)` uses one, `closed()` puts you back where you were. */
export function createRoller({ list, use, closed }) {
  const panel = document.getElementById('roller'), wheel = panel.querySelector('.wheel');
  const name = panel.querySelector('h2'), find = panel.querySelector('.find'), how = panel.querySelector('.how'), button = panel.querySelector('.use');
  const table = panel.querySelector('table');
  let items = [], at = 0, open = false;
  function turn(to) {
    at = (to + items.length) % items.length;
    [...wheel.children].forEach((el, i) => {
      let off = i - at; // the shorter way round
      if (off > items.length / 2) off -= items.length;
      if (off < -items.length / 2) off += items.length;
      const far = Math.abs(off);
      el.style.transform = `translateX(${off * 150}px) scale(${far ? 0.7 : 1.15})`;
      el.style.opacity = far > 2 ? 0 : 1 - far * 0.33;
      el.style.zIndex = 5 - Math.round(far);
      el.classList.toggle('on', !far);
    });
    const item = items[at];
    name.textContent = item.name + (item.count ? ` × ${item.count}` : '') + (item.note ? ` · ${item.note}` : '');
    find.textContent = item.find; how.textContent = keyText(item.use);
    button.hidden = !item.usable;
    // a list to read, for the things that have one: its first row is the headings
    table.hidden = !item.table;
    table.replaceChildren(...(item.table || []).map((row, i) => {
      const tr = document.createElement('tr');
      tr.append(...row.map(text => Object.assign(document.createElement(i ? 'td' : 'th'), { textContent: text })));
      return tr;
    }));
  }
  function close() { if (!open) return; open = false; panel.hidden = true; closed(); }
  function act() { const item = items[at]; if (!item.usable) return; close(); use(item.kind); }
  button.onclick = act;
  panel.querySelector('.leave').onclick = close;
  // a long list scrolls by itself, without turning the wheel of items
  table.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  panel.addEventListener('wheel', e => turn(at + Math.sign(e.deltaY || e.deltaX)), { passive: true });
  return {
    get open() { return open; },
    show() {
      items = list(); at = 0; open = true; panel.hidden = false;
      wheel.replaceChildren(...items.map((item, i) => {
        const el = document.createElement('button'), icon = document.createElement(MARKS[item.kind] ? 'span' : 'img');
        if (MARKS[item.kind]) icon.textContent = MARKS[item.kind];
        else { icon.src = item.kind === 'brochure' ? 'assets/blue-locus/brochure.svg' : picture(item.kind); icon.alt = item.name; }
        if (item.kind === 'brochure') icon.className = 'flat'; // a sheet of paper has corners: keep them in the circle
        el.append(icon); el.onclick = () => i === at ? act() : turn(i);
        return el;
      }));
      turn(0);
    },
    /** A key pressed while it is up: `code` is what the key does now. */
    key(e, code) {
      e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP' || code === 'KeyI') return close();
      if (e.code === 'ArrowLeft' || e.code === 'ArrowUp' || code === 'KeyA') return turn(at - 1);
      if (e.code === 'ArrowRight' || e.code === 'ArrowDown' || code === 'KeyD') return turn(at + 1);
      if (!e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) act();
    },
  };
}
