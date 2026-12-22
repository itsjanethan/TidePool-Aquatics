import { SPECIES } from '../../data/species';
import { createFish } from '../../sim/fish';
import { newGame } from '../../sim/newGame';
import { Rng } from '../../core/rng';
import type { TankState } from '../../sim/types';
import type { SubjectAgent } from './portrait';

// Build isolated observation subjects. They never enter a player's inventory,
// the live display tank, the collection log or the saved RNG stream.
export function showcase(tank: TankState) {
  const s = newGame({ seed: 6413 }),
    rng = new Rng(133);
  return SPECIES.map((sp) => {
    const habitat = sp.terra ? (sp.terra.climate === 'arid' ? 'terrarium' : 'vivarium') : undefined;
    const display: TankState = { ...tank, habitat, waterType: sp.waterType };
    const fish = createFish(s, rng, {
      speciesId: sp.id,
      morphId: sp.id === 'guppy' ? 'blue_mosaic' : sp.morphs[0].id,
      origin: 'starter',
      sizeFraction: 1,
      quality: 0.9,
      tankId: null,
    });
    const a: SubjectAgent = {
      fish,
      sp,
      x: 480,
      y: sp.swimLevel === 'bottom' || sp.terra ? 501 : 285,
      z: 1,
      heading: 1,
      sprite: { rotation: 0 },
      mode: 'rest',
    };
    return { name: sp.commonName, display, a };
  });
}
