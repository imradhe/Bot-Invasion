// Which key does what. The game reads keys by their original names, so a rebound key is translated to the
// original on the way in, and the key names in prompts and hints are translated on the way out.
const KEY = 'rescue.keys.v1';
export const ACTIONS = [ // [action, what it says, its usual key]
  ['forward', 'Walk forward', 'KeyW'], ['back', 'Walk back', 'KeyS'], ['left', 'Walk left', 'KeyA'], ['right', 'Walk right', 'KeyD'],
  ['run', 'Sprint', 'ShiftLeft'], ['jump', 'Jump', 'Space'], ['sneak', 'Crouch and sneak', 'KeyC'], ['dodge', 'Dodge', 'KeyQ'],
  ['use', 'Use, pick up, doors', 'KeyF'], ['eat', 'Eat at a canteen', 'KeyE'], ['locator', 'Locator', 'KeyL'], ['inventory', 'Inventory', 'KeyI'],
  ['camera', 'Camera distance', 'KeyV'], ['sound', 'Sound on or off', 'KeyM'],
];
const usual = Object.fromEntries(ACTIONS.map(([a, , code]) => [a, code]));
const bound = { ...usual };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  for (const a in usual) if (typeof saved?.[a] === 'string') bound[a] = saved[a];
} catch { /* a blocked or broken save just means the usual keys */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(bound)); } catch { /* for this visit only */ } };

/** The keys that stay as they are: they work the menus and the canteen's list. */
export const reserved = code => ['Escape', 'Enter', 'NumpadEnter', 'KeyP'].includes(code) || /^(Digit|Numpad)/.test(code);
/** The usual name of the key just pressed, going by what it does now. */
export function canon(code) {
  const action = Object.keys(bound).find(a => bound[a] === code);
  if (action) return usual[action];
  if (code === 'ShiftRight' && bound.run === 'ShiftLeft') return 'ShiftLeft';
  return Object.values(usual).includes(code) ? '' : code; // a key moved elsewhere no longer does its old job
}
export const keyName = code => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' })[code] || code.replace(/^(Key|Digit)/, '');
export const boundTo = action => bound[action];
/** Give an action a key; whatever had that key takes the old one. */
export function bind(action, code) {
  const other = Object.keys(bound).find(a => a !== action && bound[a] === code);
  if (other) bound[other] = bound[action];
  bound[action] = code; keep();
}
export function resetKeys() { Object.assign(bound, usual); keep(); }

/** Put the keys you actually use into a line written for the usual ones. */
export function keyText(text) {
  const now = Object.fromEntries(ACTIONS.map(([a, , code]) => [keyName(code), keyName(bound[a])]));
  const of = name => now[name] || name;
  return text
    .replace('W A S D', ['forward', 'left', 'back', 'right'].map(a => keyName(bound[a])).join(' '))
    .replace(/\b(Press|press|Hold) (Shift|[A-Z])\b/g, (_, verb, k) => `${verb} ${of(k)}`)
    .replace(/\bL or Esc\b/, `${of('L')} or Esc`);
}

/** Write a line into an element, with its *starred* words picked out. */
export function write(el, text) {
  el.replaceChildren(...text.split('*').map((part, i) => i % 2 ? Object.assign(document.createElement('em'), { textContent: part }) : part));
  return el;
}
