import river from './textures/river.webp';
import live from './textures/livebearers.webp';
import temperate from './textures/temperate.webp';
import colour from './textures/colour.webp';
import inverts from './textures/inverts.webp';
import forest from './textures/forest.webp';
import planted from './textures/planted.webp';
import substrate from './textures/substrate.webp';
import reefWater from './textures/reef.webp';
import type { FishEntity, TankState } from '../../sim/types';
import { clamp } from '../../core/math';

export type Kind = 'fish' | 'bottom' | 'gecko' | 'frog' | 'shell' | 'shrimp' | 'spider';
type Plate = [string, number, number, number, number, Kind?];
const plates: Record<string, Plate> = {
  neon_tetra: [river, 4, 139, 1075, 427],
  bronze_cory: [river, 0, 737, 1086, 566, 'bottom'],
  'guppy/red_delta': [live, 5, 85, 584, 369],
  'guppy/blue_mosaic': [live, 595, 75, 602, 375],
  platy: [live, 595, 502, 604, 320],
  'platy/blue_wag': [live, 3, 501, 582, 320],
  bristlenose: [live, 0, 903, 603, 296, 'bottom'],
  guppy: [live, 607, 949, 592, 235],
  endler: [temperate, 6, 123, 531, 208],
  molly: [temperate, 542, 91, 538, 271],
  zebra_danio: [temperate, 0, 449, 542, 205],
  white_cloud: [temperate, 547, 443, 539, 215],
  medaka: [temperate, 0, 784, 537, 203],
  rosy_barb: [temperate, 543, 747, 543, 276],
  hillstream_loach: [temperate, 0, 1131, 535, 179, 'bottom'],
  paradise_fish: [temperate, 543, 1103, 543, 267],
  fancy_goldfish: [colour, 0, 0, 520, 360],
  'fancy_goldfish/calico': [colour, 561, 0, 525, 360],
  'fancy_goldfish/moor': [colour, 0, 365, 520, 368],
  'fancy_goldfish/redcap': [colour, 534, 365, 552, 368],
  german_blue_ram: [colour, 5, 733, 518, 352],
  clownfish: [colour, 538, 751, 548, 307],
  royal_gramma: [colour, 0, 1127, 539, 321],
  banggai_cardinal: [colour, 548, 1060, 538, 388],
  cherry_shrimp: [inverts, 0, 0, 601, 289, 'shrimp'],
  crystal_shrimp: [inverts, 609, 0, 590, 289, 'shrimp'],
  amano_shrimp: [inverts, 0, 302, 594, 306, 'shrimp'],
  cleaner_shrimp: [inverts, 595, 290, 604, 320, 'shrimp'],
  nerite_snail: [inverts, 55, 616, 503, 303, 'shell'],
  mystery_snail: [inverts, 603, 616, 596, 303, 'shell'],
  hermit_crab: [inverts, 0, 925, 602, 387, 'shell'],
  turbo_snail: [inverts, 621, 925, 578, 387, 'shell'],
  dart_frog: [forest, 56, 69, 500, 386, 'frog'],
  whites_tree_frog: [forest, 593, 75, 591, 373, 'frog'],
  fire_bellied_toad: [forest, 31, 538, 522, 341, 'frog'],
  rose_tarantula: [forest, 574, 509, 622, 395, 'spider'],
  leopard_gecko: [forest, 0, 983, 592, 238, 'gecko'],
  crested_gecko: [forest, 564, 983, 635, 238, 'gecko'],
};
export function plateFor(f: Pick<FishEntity, 'speciesId' | 'morphId'>) {
  const key = f.speciesId + '/' + f.morphId;
  return plates[key] || plates[f.speciesId];
}
const sheets = new Map<string, Promise<HTMLImageElement>>();
function load(url: string) {
  let image = sheets.get(url);
  if (!image) {
    const im = new Image();
    im.src = url;
    image = im
      .decode()
      .then(() => im)
      .catch((err) => {
        sheets.delete(url);
        throw err;
      });
    sheets.set(url, image);
  }
  return image;
}
export async function scenery(t: TankState, floor = false) {
  const dry = t.habitat === 'terrarium',
    land = !!t.habitat,
    reef = t.waterType === 'marine';
  if (!land && !floor) {
    const im = await load(reef ? reefWater : planted);
    return { im, x: 0, y: 0, width: im.width, height: im.height, floor: false };
  }
  const im = await load(substrate);
  const width = im.width / 2,
    height = im.height / 2;
  return { im, x: reef || dry ? width : 0, y: land ? 0 : height, width, height, floor: true };
}

// Fractional heights of the upper and lower edges of the muscular body.
// The rest of the sheet describes the thin fin membranes around the spine.
const tetra = [
  [0, 0.49, 0.5],
  [0.18, 0.42, 0.62],
  [0.25, 0.39, 0.61],
  [0.46, 0.331, 0.718],
  [0.6, 0.241, 0.796],
  [0.71, 0.257, 0.807],
  [0.82, 0.31, 0.78],
  [0.9, 0.378, 0.732],
  [0.956, 0.45, 0.67],
  [1, 0.547, 0.559],
];
const cory = [
  [0, 0.52, 0.53],
  [0.21, 0.43, 0.65],
  [0.36, 0.405, 0.728],
  [0.57, 0.35, 0.82],
  [0.72, 0.34, 0.86],
  [0.8, 0.39, 0.86],
  [0.9, 0.54, 0.852],
  [0.97, 0.736, 0.79],
  [1, 0.79, 0.79],
];
const common = [
  [0, 0.49, 0.51],
  [0.22, 0.38, 0.62],
  [0.35, 0.35, 0.65],
  [0.57, 0.22, 0.76],
  [0.73, 0.216, 0.8],
  [0.84, 0.27, 0.733],
  [0.94, 0.35, 0.617],
  [1, 0.48, 0.49],
];
export function bodyAt(x: number, id: string) {
  const path = id === 'neon_tetra' ? tetra : id === 'bronze_cory' ? cory : common;
  let i = 1;
  while (i < path.length - 1 && x > path[i][0]) i++;
  const a = path[i - 1],
    b = path[i],
    p = (x - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
}

export async function pigment(f: FishEntity, limit: number) {
  const [url, left, top, width, height, kind = 'fish'] = plateFor(f);
  const im = await load(url);
  const canvas = document.createElement('canvas');
  const w = (canvas.width = Math.min(limit, width)),
    h = (canvas.height = Math.round((height * w) / width));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, left, top, width, height, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  canvas.width = canvas.height = 1;
  const d = pixels.data,
    id = f.speciesId,
    m = f.morphId;
  const saturation = 0.88 + 0.22 * f.genes.quality - (0.32 * f.stress) / 100;
  for (let x = 0; x < w; x++) {
    const [a, b] = bodyAt(x / w, id);
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 10) {
        d[i + 3] = 0;
        continue;
      }
      let r = d[i],
        g = d[i + 1],
        blue = d[i + 2];
      const l = r * 0.29 + g * 0.56 + blue * 0.15;
      const fin = Math.max(a - y / h, y / h - b, (id === 'neon_tetra' ? 0.2 : 0.217) - x / w);
      if ((id === 'neon_tetra' || id === 'bronze_cory') && fin > 0) {
        const glass = clamp(fin * 38, 0, 1) * (id === 'neon_tetra' ? 0.81 : 0.53);
        d[i + 3] *= 1 - glass * (1 - Math.max(0, l - 183) / 85);
      }
      if (m === 'albino' || m === 'ivory') {
        r = l * 0.65 + 127;
        g = l * 0.72 + 87;
        blue = l * 0.71 + 78;
      }
      if (
        (id === 'cherry_shrimp' && m === 'blue') ||
        (id === 'whites_tree_frog' && m === 'blue') ||
        (id === 'guppy' && m === 'cobra_green')
      ) {
        if (m === 'cobra_green') [r, g, blue] = [g * 0.87, r, blue * 0.6];
        else [r, g, blue] = [blue * 0.65, g * 0.86, Math.max(r, g)];
      }
      if (
        (id === 'crystal_shrimp' && m === 'cbs' && r > g * 1.55) ||
        (id === 'clownfish' && m === 'black' && r > blue * 1.55) ||
        (id === 'cherry_shrimp' && m === 'chocolate')
      ) {
        r = l * 0.33;
        g = l * 0.27;
        blue = l * 0.265;
      }
      if (id === 'dart_frog' && m !== 'azureus' && blue > r * 1.4) [r, g, blue] = [blue * 1.2, blue, g * 0.28];
      if (id === 'molly' && m !== 'black') {
        const spot = Math.sin((x / w) * 36 + Math.cos((y / h) * 24)) + Math.sin((y / h) * 33 + Math.cos((x / w) * 29));
        if (spot < 1.36 && x < w * 0.84) {
          r = l + 145;
          g = l + (m === 'gold' ? 80 : 142);
          blue = l + (m === 'gold' ? 0 : 137);
        }
      }
      if (
        m === 'gold' ||
        m === 'golden' ||
        m === 'yellow' ||
        m === 'himedaka' ||
        m === 'sunset' ||
        m === 'mickey' ||
        m === 'tangerine' ||
        m === 'super_red'
      ) {
        r = Math.max(r, l * 1.25);
        g = Math.max(g, r * (m === 'super_red' || m === 'tangerine' ? 0.44 : 0.72));
        blue = blue * 0.55;
      }
      if (
        m === 'electric' ||
        m === 'miyuki' ||
        m === 'japan_blue' ||
        (m === 'blue' && id !== 'cherry_shrimp' && id !== 'whites_tree_frog')
      )
        [r, g, blue] = [l * 0.62, l * 1.09, l * 1.56];
      if (m === 'mack_snow' || (m === 'dalmatian' && id === 'crested_gecko')) [r, g, blue] = [l * 1.25, l * 1.23, l * 1.2];
      const grey = (r + g + blue) / 3;
      d[i] = grey + (r - grey) * saturation;
      d[i + 1] = grey + (g - grey) * saturation;
      d[i + 2] = grey + (blue - grey) * saturation;
    }
  }
  return { pixels, kind, id };
}
