// Cheat codes: just type one while playing. Type it again to turn it off. Nothing is saved.
// The words are campus lingo and campus names, so nobody guesses what one does without its chit.
export const CODES = { // [word written on the chit, what it switches, what you are told]
  HEALTH: ['OREO', 'health', 'Infinite health'],
  FLY: ['DOGFATHER', 'fly', 'Rocket boots. Space rises, C sinks, Shift boosts, F to land'],
  FAST: ['KIKO', 'fast', 'Fast walking'],
  JUMP: ['NTNS', null, 'Jump anywhere'],
  GHOST: ['TANTRA', 'ghost', 'Invisible to bots'],
  FREEZE: ['MELTDOWN', 'freeze', 'The bots are frozen'],
  SLOW: ['FACCHA', 'slow', 'Slow motion, for everyone but you'],
  JOIN: ['ZUBIN', 'join', 'Three bots fight on your side'],
  TIME: ['ENDSEMS', null, 'Changes the time of day'],
  RAIN: ['WISEWENDY', 'rain', 'Rain'],
  CLOUDY: ['FELICITY', 'cloudy', 'Cloudy sky'],
  OPEN: ['LANDOWN', 'open', 'Nilgiri and OBH are open'],
  ARMOUR: ['JAGRUTI', 'armour', 'Armour. Bots blow up when they touch you'],
  WEAPONS: ['MAGGIMAGGIMAGGI', 'weapons', 'All weapons. Scroll to change'],
  WHEELS: ['NOPDAPLEASE', 'wheels', 'Wheels on your feet. Shift is much faster'],
};
const PAUSE = 1500; // milliseconds between letters before a code is given up on
const LONGEST = Math.max(...Object.values(CODES).map(([word]) => word.length));

/** `used(code, about, on)` is told of each code completed. */
export function createCheats(used) {
  const on = Object.fromEntries(Object.values(CODES).flatMap(([, flag]) => flag ? [[flag, false]] : []));
  let typed = '', last = 0;
  return {
    on,
    /** Take a key press. True if it was part of a code, and so must not do its usual job. */
    type(key, now = performance.now()) {
      if (now - last > PAUSE) typed = '';
      last = now;
      if (!/^Key[A-Z]$/.test(key)) { if (!/^(Shift|Space)/.test(key)) typed = ''; return false; }
      typed = (typed + key[3]).slice(-LONGEST);
      const code = Object.keys(CODES).find(c => typed.endsWith(CODES[c][0]));
      if (code) {
        const [, flag, about] = CODES[code];
        typed = '';
        if (flag) on[flag] = !on[flag];
        used(code, about, flag && on[flag]);
        return true;
      }
      // two letters or more into a code: hold back what they would normally do (the I of KIKO, the E of MELTDOWN)
      return Object.values(CODES).some(([word]) => [...word].some((_, i) => i && typed.endsWith(word.slice(0, i + 1))));
    },
  };
}
