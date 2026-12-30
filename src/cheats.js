// Cheat codes: press T, type a code, press Enter. The same code again turns it off. Nothing is saved.
export const CODES = {
  HEALTH: ['health', 'Infinite health'],
  FLY: ['fly', 'Flying: hold Space to rise, C to sink'],
  FAST: ['fast', 'Fast walking'],
  JUMP: [null, 'Jump anywhere: then click the map'],
};

/** `used(code, on)` is told of each code entered; `closed()` when the box goes away without a jump. */
export function createCheats({ used, closed }) {
  const on = { health: false, fly: false, fast: false };
  const box = document.createElement('div'), list = document.createElement('ul'), input = document.createElement('input'), note = document.createElement('p');
  box.id = 'cheats'; box.hidden = true;
  Object.assign(input, { type: 'text', placeholder: 'Type a code, then Enter', autocomplete: 'off', spellcheck: false, maxLength: 12 });
  const style = document.createElement('style');
  style.textContent = `#cheats{position:fixed;z-index:7;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,92vw);box-sizing:border-box;padding:18px 20px;background:#11161ef2;color:#fff;border:2px solid #ffd23f;border-radius:10px;font-weight:700}
#cheats[hidden]{display:none}
#cheats h2{margin:0 0 10px;font-size:18px;color:#ffd23f}
#cheats ul{list-style:none;margin:0 0 12px;padding:0;font-size:13px}
#cheats li{display:flex;gap:10px;padding:4px 0}
#cheats li b{width:64px;flex:none;color:#53e0ff}
#cheats li.on::after{content:'ON';margin-left:auto;color:#53c653}
#cheats input{width:100%;box-sizing:border-box;font:inherit;padding:8px 10px;text-transform:uppercase;border-radius:6px;border:1px solid #5a6676;background:#000;color:#fff}
#cheats input::placeholder{text-transform:none}
#cheats p{margin:8px 0 0;font-size:12px;opacity:.7}`;
  box.append(Object.assign(document.createElement('h2'), { textContent: 'Cheats' }), list, input, note);
  document.head.append(style); document.body.append(box);
  const write = () => list.replaceChildren(...Object.entries(CODES).map(([code, [flag, about]]) => {
    const li = document.createElement('li');
    li.className = flag && on[flag] ? 'on' : '';
    li.append(Object.assign(document.createElement('b'), { textContent: code }), about);
    return li;
  }));
  const hide = () => { box.hidden = true; input.blur(); };
  input.addEventListener('keydown', e => {
    e.stopPropagation(); // typing here does not walk or fight
    if (e.key === 'Escape') { hide(); return closed(); }
    if (e.key !== 'Enter') return;
    const code = input.value.trim().toUpperCase();
    if (!code) { hide(); return closed(); }
    if (!CODES[code]) { note.textContent = 'No such code.'; input.select(); return; }
    const [flag] = CODES[code];
    if (flag) on[flag] = !on[flag];
    hide(); used(code, flag && on[flag]);
  });
  return {
    on,
    get open() { return !box.hidden; },
    show() { write(); input.value = ''; note.textContent = 'Press Esc to close.'; box.hidden = false; input.focus(); },
    hide,
  };
}
