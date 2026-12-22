/**
 * Room dressing painted over the plain floor and wall tiles: floorboards that
 * run on from tile to tile, rugs, wall panelling, light from windows and lamps,
 * and soft shade where walls meet the floor. Static, and never walkable-relevant.
 */
import type { FloorLayout, FloorTheme } from '../../data/shopLayout';
import { TILE } from '../../data/shopLayout';
import { Rng } from '../../core/rng';
import { px, shade, type Ctx } from './pixel';

interface RoomLook {
  boards?: { tones: string[]; gap: string };
  /** Rug under the benches and in the aisle: [field, border, thread]. */
  rug?: [string, string, string];
  /** Light through windows and from ceiling lamps, as "r,g,b". */
  sun?: string;
  lamp: string;
  shade: string;
  panel?: string;
}

const LOOKS: Record<FloorTheme, RoomLook> = {
  shop: { boards: { tones: ['#d8b17a', '#d2a970', '#dcb883', '#cda268', '#d5ad75'], gap: '#a97c49' }, rug: ['#2f7f86', '#e9d9a8', '#3f979c'], sun: '255,232,170', lamp: '255,226,168', shade: '52,24,30', panel: '#6ba79c' },
  cool: { boards: { tones: ['#b8a58a', '#b09c80', '#bfae95', '#a99478'], gap: '#806c52' }, rug: ['#4a6a94', '#dfe6ee', '#5d7eaa'], sun: '214,236,255', lamp: '255,238,206', shade: '26,30,52', panel: '#8cb0c4' },
  marine: { lamp: '90,170,255', shade: '4,10,30', panel: '#174368' },
  basement: { lamp: '255,226,170', shade: '20,18,26' },
  reef: { lamp: '110,200,255', shade: '4,18,30', panel: '#1f6570' },
  vivarium: { boards: { tones: ['#a4764a', '#9b6d42', '#ab7f53', '#92653b'], gap: '#6a4526' }, rug: ['#5a7a3a', '#e2d6a0', '#6d8f49'], sun: '255,236,160', lamp: '255,214,140', shade: '30,20,14', panel: '#57743c' },
};

const isFloor = (l: FloorLayout, x: number, y: number): boolean => l.tiles[y]?.[x] === '.';

/** Long boards laid across the room with staggered ends, instead of one repeated tile. */
export function paintBoards(ctx: Ctx, l: FloorLayout): void {
  const look = LOOKS[l.theme].boards;
  if (!look) return;
  const rng = new Rng(l.theme.length * 977 + l.width);
  const clip = (x: number, y: number, w: number, h: number, c: string) => {
    for (let k = x; k < x + w; k++) if (isFloor(l, Math.floor(k / TILE), Math.floor(y / TILE))) px(ctx, k, y, c, 1, h);
  };
  for (let y = 0; y < l.height * TILE; y += 8) {
    let x = -rng.int(0, 40);
    while (x < l.width * TILE) {
      const len = rng.int(30, 58);
      const tone = rng.pick(look.tones);
      clip(x, y, len, 8, tone);
      clip(x, y, len, 1, shade(tone, 0.1));
      clip(x, y + 7, len, 1, look.gap);
      clip(x + len - 1, y, 1, 7, shade(look.gap, 0.08));
      // A little grain, never enough to be busy.
      for (let i = 0; i < 2; i++) clip(x + rng.int(3, len - 12), y + rng.int(2, 5), rng.int(5, 11), 1, shade(tone, rng.chance(0.5) ? -0.05 : 0.05));
      x += len;
    }
  }
}

function rug(ctx: Ctx, x: number, y: number, w: number, h: number, [field, border, thread]: [string, string, string]): void {
  ctx.fillStyle = 'rgba(40,20,20,.18)';
  ctx.fillRect(x + 1, y + 2, w, h);
  px(ctx, x, y, field, w, h);
  px(ctx, x + 2, y + 2, border, w - 4, 1);
  px(ctx, x + 2, y + h - 3, border, w - 4, 1);
  px(ctx, x + 2, y + 2, border, 1, h - 4);
  px(ctx, x + w - 3, y + 2, border, 1, h - 4);
  // Fish-scale weave.
  for (let j = 5; j < h - 5; j += 4) for (let i = 5 + ((j >> 2) % 2) * 3; i < w - 6; i += 6) {
    px(ctx, x + i, y + j, thread, 3, 1);
    px(ctx, x + i + 1, y + j + 1, thread, 1, 1);
  }
  for (let j = 1; j < h; j += 2) {
    px(ctx, x - 1, y + j, border, 1, 1);
    px(ctx, x + w, y + j, border, 1, 1);
  }
}

/** Everything that lies on the floor, under furniture and people. */
export function paintRugs(ctx: Ctx, l: FloorLayout): void {
  const colours = LOOKS[l.theme].rug;
  if (!colours) return;
  for (const b of l.props.filter((p) => p.kind === 'bench')) {
    if (isFloor(l, b.x, b.y + 1)) rug(ctx, b.x * TILE - 6, b.y * TILE - 4, b.w * TILE + 12, 32, colours);
  }
}

/** Panelling along the lower wall, then shade and light over the whole room. */
export function paintRoomLight(ctx: Ctx, l: FloorLayout): void {
  const look = LOOKS[l.theme];
  const W = l.width * TILE;
  const H = l.height * TILE;
  if (look.panel) {
    for (let x = TILE; x < W - TILE; x += 16) {
      px(ctx, x, 20, shade(look.panel, -0.18), 16, 1);
      px(ctx, x + 2, 22, look.panel, 12, 4);
      px(ctx, x + 2, 22, shade(look.panel, 0.18), 12, 1);
    }
  }
  const soft = (x0: number, y0: number, x1: number, y1: number, a: number, rect: [number, number, number, number]) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(${look.shade},${a})`);
    g.addColorStop(1, `rgba(${look.shade},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(...rect);
  };
  // Where the floor meets the walls.
  soft(0, 32, 0, 50, 0.34, [TILE, 32, W - 2 * TILE, 18]);
  soft(TILE, 0, TILE + 20, 0, 0.26, [TILE, 32, 20, H - 48]);
  soft(W - TILE, 0, W - TILE - 20, 0, 0.26, [W - TILE - 20, 32, 20, H - 48]);
  soft(0, H - TILE, 0, H - TILE - 22, 0.24, [TILE, H - TILE - 22, W - 2 * TILE, 22]);
  soft(0, 0, 0, 18, 0.3, [TILE, 3, W - 2 * TILE, 18]);
  // Corners fall away, so the middle of the room feels lit.
  const v = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.3, W / 2, H * 0.52, W * 0.62);
  v.addColorStop(0, `rgba(${look.shade},0)`);
  v.addColorStop(1, `rgba(${look.shade},.26)`);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // Pools of lamplight down the aisles.
  ctx.globalCompositeOperation = 'soft-light';
  for (const [fx, fy] of [[0.24, 0.42], [0.56, 0.42], [0.86, 0.42], [0.24, 0.8], [0.56, 0.82], [0.86, 0.78]]) {
    const g = ctx.createRadialGradient(W * fx, H * fy, 4, W * fx, H * fy, 74);
    g.addColorStop(0, `rgba(${look.lamp},.62)`);
    g.addColorStop(1, `rgba(${look.lamp},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Where windows are painted, in shop pixels (the scene lays moving daylight below them). */
export function windowsOf(l: FloorLayout): number[] {
  return l.theme === 'shop' ? [20 * TILE + 17] : l.theme === 'cool' ? [2 * TILE + 7, 26 * TILE + 15] : l.theme === 'vivarium' ? [26 * TILE + 15] : [];
}

export function sunOf(l: FloorLayout): string | null {
  return LOOKS[l.theme].sun ?? null;
}
