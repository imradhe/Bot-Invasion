// The choices made on the pause screen. They belong to the machine, not to the saved game, so they are kept apart from it.
const KEY = 'rescue.settings.v1';
// a machine with little memory or few cores starts on Low; the choice can still be changed
const weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
const DEFAULTS = { quality: weak ? 'low' : 'medium', effects: true, volume: 80, sensitivity: 100, invert: false, brightness: 100 };

export const settings = { ...DEFAULTS };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  for (const k in DEFAULTS) if (typeof saved?.[k] === typeof DEFAULTS[k]) settings[k] = saved[k];
} catch { /* a blocked or broken save just means the defaults */ }

/** Fill in the panel from what is kept, and call `changed` with the name of whatever is touched. */
export function settingsPanel(changed) {
  const $ = id => document.getElementById(id);
  const fields = document.querySelectorAll('#settings [data-set]');
  const show = () => {
    for (const f of fields) {
      const v = settings[f.dataset.set];
      if (f.type === 'checkbox') f.checked = v;
      else if (f.type === 'radio') f.checked = f.value === v;
      else { f.value = v; f.nextElementSibling.textContent = `${v}%`; }
    }
  };
  for (const f of fields) f.addEventListener('input', () => {
    const k = f.dataset.set;
    settings[k] = f.type === 'checkbox' ? f.checked : f.type === 'radio' ? f.value : Number(f.value);
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* kept for this visit only */ }
    show(); changed(k);
  });
  const open = yes => { $('settings').hidden = !yes; $('controls').hidden = yes; $('tune').textContent = yes ? 'Controls' : 'Settings'; };
  $('tune').onclick = () => open($('settings').hidden);
  show();
  return {
    show,
    /** The pause screen offers settings; the story's cards do not. */
    offer(yes) { open(false); $('controls').hidden = !yes; $('tune').hidden = !yes; },
  };
}
