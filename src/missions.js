// The four zones, their missions (played in order) and the boss at the end.
import { sound } from './audio.js';

const ZONES = ['dog', 'cat', 'bunny', 'hamster'];
const HACK_TIME = 35, BATTERIES = 3;

export function createMissions({ combat, rescue, loot, player, say }) {
  const zones = ZONES.map(kind => {
    const pet = rescue.pets.find(p => p.kind === kind);
    return { pet, camp: pet.campAt, brief: pet.campAt.brief };
  });
  const state = { bossDefeated: false, won: false };
  let hack = null, announced = 0;

  const gate = {
    check(pet) {
      const camp = pet.campAt;
      if (!camp.active) return { ready: false, text: 'Locked. Finish the earlier zones first.' };
      if (!camp.cleared) return { ready: false, text: 'Destroy the camp\'s bots to unlock this cage' };
      if (hack?.pet === pet) return { ready: false, text: `Hacking… ${Math.floor(hack.done / HACK_TIME * 100)}%  (stay close)` };
      if (pet.kind === 'cat' && !pet.unlocked && loot.bag.battery < BATTERIES)
        return { ready: false, text: `The lock needs ${BATTERIES} batteries (you have ${loot.bag.battery})` };
      if (pet.kind === 'hamster' && !pet.unlocked) return { ready: true, text: 'F: start hacking the lock' };
      return { ready: true, text: `F: free ${pet.name}` };
    },
    /** Called on F. Returns true if the cage opens now. */
    open(pet) {
      if (pet.kind === 'cat' && !pet.unlocked) { loot.bag.battery -= BATTERIES; loot.render(); }
      if (pet.kind === 'hamster' && !pet.unlocked) {
        hack = { pet, done: 0, wave: 2 };
        say('Hacking started. Hold your ground!'); sound('alert');
        return false;
      }
      pet.unlocked = true;
      return true;
    },
  };
  rescue.setGate(gate);

  function refresh() {
    zones.forEach((z, i) => {
      const unlocked = i === 0 || zones[i - 1].pet.state === 'home' || z.pet.state === 'home';
      if (unlocked && !z.camp.active) combat.activate(z.camp);
    });
  }

  function update(dt) {
    refresh();
    const reached = zones.filter(z => z.camp.active).length;
    if (reached > announced) {
      if (announced) say(`Zone ${reached} unlocked: ${zones[reached - 1].camp.name}`);
      announced = reached;
    }
    if (hack) {
      const near = Math.hypot(player.x - hack.pet.x, player.y - hack.pet.y) < 7;
      if (near) hack.done += dt;
      if ((hack.wave -= dt) <= 0) {
        hack.wave = 7;
        combat.ambush({ x: hack.pet.x + 16, y: hack.pet.y + 10 }, ['scout', 'scout', 'shooter']);
      }
      if (hack.done >= HACK_TIME) { const { pet } = hack; hack = null; pet.unlocked = true; rescue.release(pet); }
    }
    if (rescue.home === zones.length && !state.bossDefeated && !combat.boss) {
      combat.spawnBoss();
      say(`The Overlord has landed at ${zones[2].camp.name}!`); sound('alert');
    }
    if (combat.bossDown && !state.bossDefeated) { state.bossDefeated = true; return 'won'; }
    return null;
  }

  function objective() {
    if (state.bossDefeated) return 'The campus is safe. Explore as you like.';
    if (rescue.home === zones.length) return `Defeat the Overlord at ${zones[2].camp.name}.`;
    const i = zones.findIndex(z => z.pet.state !== 'home'), z = zones[i];
    if (z.pet.state !== 'caged') return `Zone ${i + 1}: walk ${z.pet.name} to the shelter (green).`;
    if (hack) return `Zone ${i + 1}: hacking ${Math.floor(hack.done / HACK_TIME * 100)}%. Stay by the cage.`;
    if (!combat.gun.owned.has('blaster')) {
      const have = (k, n) => `${Math.min(loot.bag[k], n)}/${n}`;
      return `Zone ${i + 1}: ${z.brief}\nBlaster parts: 🔩 ${have('scrap', 10)}  💾 ${have('circuit', 3)}  🔋 ${have('battery', 2)}`;
    }
    return `Zone ${i + 1}: ${z.brief}`;
  }

  return { zones, state, update, objective, interrupt: () => hack = null, refresh };
}
