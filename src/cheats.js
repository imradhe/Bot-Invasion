// Cheat codes: just type one while playing. Type it again to turn it off. Nothing is saved.
const CODES = {
  HEALTH: ['health', 'Infinite health'],
  FLY: ['fly', 'Flying. Space rises, C sinks, Shift is faster, F to land'],
  FAST: ['fast', 'Fast walking'],
  JUMP: [null, 'Jump anywhere'],
  GHOST: ['ghost', 'Invisible to bots'], // (not INVISIBLE: its first letter opens the inventory)
};
const PAUSE = 1500; // milliseconds between letters before a code is given up on

/** `used(code, about, on)` is told of each code completed. */
export function createCheats(used) {
  const on = { health: false, fly: false, fast: false, ghost: false };
  let typed = '', last = 0;
  return {
    on,
    /** Take a key press. True if it was part of a code, and so must not do its usual job. */
    type(key, now = performance.now()) {
      if (now - last > PAUSE) typed = '';
      last = now;
      if (!/^Key[A-Z]$/.test(key)) { if (!/^(Shift|Space)/.test(key)) typed = ''; return false; }
      typed = (typed + key[3]).slice(-10);
      const code = Object.keys(CODES).find(c => typed.endsWith(c));
      if (code) {
        const [flag, about] = CODES[code];
        typed = '';
        if (flag) on[flag] = !on[flag];
        used(code, about, flag && on[flag]);
        return true;
      }
      // two letters or more into a code: hold back what they would normally do (the L of HEALTH, the P of JUMP)
      return Object.keys(CODES).some(c => [...c].some((_, i) => i && typed.endsWith(c.slice(0, i + 1))));
    },
  };
}
