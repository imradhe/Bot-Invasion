// Progress is kept in this browser's local storage.
const KEY = 'campus-pet-rescue-v2';
let discarded = false;

export function loadSave() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function writeSave(data) {
  if (!discarded) try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { console.warn('Could not save', e); }
}
export function newGame() {
  discarded = true;
  try { localStorage.removeItem(KEY); } catch { /* storage is off: a reload starts over anyway */ }
  location.reload();
}

export function snapshot({ player, clock, combat, rescue, loot, missions, stats }) {
  return {
    player: { x: player.x, y: player.y, h: player.h, hp: player.hp, armour: player.armour },
    money: loot.wallet.money,
    ammo: combat.gun.ammo,
    reserve: combat.gun.reserve,
    stats,
    time: clock.time,
    weapon: combat.gun.weapon,
    destroyed: combat.destroyed,
    cleared: combat.camps.filter(c => c.cleared).map(c => c.name),
    pets: Object.fromEntries(rescue.pets.map(p => [p.kind, { home: p.state === 'home', unlocked: !!p.unlocked }])),
    bag: loot.bag,
    made: [...loot.made],
    boss: missions.state.bossDefeated,
  };
}
export function restore(data, { player, clock, combat, rescue, loot, missions, stats }) {
  Object.assign(player, data.player);
  clock.time = data.time;
  combat.destroyed = data.destroyed;
  for (const camp of combat.camps) camp.cleared = data.cleared.includes(camp.name);
  for (const pet of rescue.pets) {
    const saved = data.pets[pet.kind];
    pet.unlocked = saved.unlocked;
    if (saved.home) rescue.sendHome(pet);
  }
  loot.restore(data.bag, data.made, data.money);
  Object.assign(combat.gun.ammo, data.ammo);
  Object.assign(combat.gun.reserve, data.reserve);
  Object.assign(stats, data.stats);
  missions.state.bossDefeated = data.boss;
  missions.refresh();
}
