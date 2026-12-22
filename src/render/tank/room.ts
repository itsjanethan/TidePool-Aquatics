/**
 * The room around the tank: a dim wall catching the tank's own light, the
 * cabinet it stands on and the floor below. One soft picture with a hole where
 * the tank goes, so it also hides leaves that lean past the glass. It fills the
 * tall space above and below the tank on phones.
 */
import Phaser from 'phaser';

const S = 0.5;
export const ROOM = { x: -900, y: -760, w: 2760, h: 2900 };

export interface Opening { left: number; right: number; top: number; bottom: number }

function wood(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, base: [number, number, number], seed: number): void {
  const g = c.createLinearGradient(0, y, 0, y + h);
  const tone = (k: number) => `rgb(${base.map((v) => Math.round(v * k)).join(',')})`;
  g.addColorStop(0, tone(1.18));
  g.addColorStop(0.2, tone(1));
  g.addColorStop(1, tone(0.62));
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  // Grain: long, faint, slightly wavering lines.
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  for (let i = 0; i < w / 5; i++) {
    const gx = x + ((i * 5.3 + seed * 17.7) % w);
    c.strokeStyle = i % 3 ? 'rgba(20,10,4,.13)' : 'rgba(255,220,170,.05)';
    c.lineWidth = 0.6 + (i % 4) * 0.35;
    c.beginPath();
    for (let gy = y; gy <= y + h; gy += 16) c.lineTo(gx + Math.sin(gy * 0.013 + i * 1.7 + seed) * 3.4, gy);
    c.stroke();
  }
  c.restore();
}

function paint(c: CanvasRenderingContext2D, o: Opening, land: boolean): void {
  c.setTransform(S, 0, 0, S, -ROOM.x * S, -ROOM.y * S);
  const cx = (o.left + o.right) / 2;
  const cabinetTop = o.bottom;
  const cabinetBottom = cabinetTop + 460;
  const x0 = o.left - 6;
  const w = o.right - o.left + 12;
  // Wall, lit by the tank.
  c.fillStyle = '#0b151b';
  c.fillRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
  const glow = c.createRadialGradient(cx, (o.top + o.bottom) / 2, 120, cx, (o.top + o.bottom) / 2, 1180);
  glow.addColorStop(0, land ? 'rgba(150,118,66,.62)' : 'rgba(46,132,138,.62)');
  glow.addColorStop(0.45, land ? 'rgba(74,58,40,.42)' : 'rgba(22,72,84,.42)');
  glow.addColorStop(1, 'rgba(8,14,20,0)');
  c.fillStyle = glow;
  c.fillRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
  // Upright wall boards, barely there.
  for (let x = ROOM.x; x < ROOM.x + ROOM.w; x += 132) {
    c.fillStyle = 'rgba(0,0,0,.2)';
    c.fillRect(x, ROOM.y, 3, cabinetBottom - ROOM.y);
    c.fillStyle = 'rgba(190,230,230,.03)';
    c.fillRect(x + 3, ROOM.y, 4, cabinetBottom - ROOM.y);
  }
  // Floor.
  const f = c.createLinearGradient(0, cabinetBottom, 0, cabinetBottom + 700);
  f.addColorStop(0, '#152024');
  f.addColorStop(0.25, '#101a1e');
  f.addColorStop(1, '#070d10');
  c.fillStyle = f;
  c.fillRect(ROOM.x, cabinetBottom - 26, ROOM.w, ROOM.y + ROOM.h - cabinetBottom + 26);
  c.fillStyle = 'rgba(0,0,0,.4)';
  c.fillRect(ROOM.x, cabinetBottom - 30, ROOM.w, 6);
  // Cabinet: a top board, two doors with brass pulls, and a dark plinth.
  c.fillStyle = 'rgba(0,0,0,.4)';
  c.filter = 'blur(14px)';
  c.fillRect(x0 - 26, cabinetTop + 26, w + 52, cabinetBottom - cabinetTop);
  c.filter = 'none';
  wood(c, x0, cabinetTop, w, cabinetBottom - cabinetTop - 22, [92, 60, 38], 3);
  wood(c, x0 - 14, cabinetTop, w + 28, 22, [126, 84, 54], 9);
  c.fillStyle = 'rgba(0,0,0,.42)';
  c.fillRect(x0, cabinetTop + 22, w, 9);
  c.fillStyle = '#120c09';
  c.fillRect(x0 + 14, cabinetBottom - 22, w - 28, 22);
  const dw = (w - 74) / 2;
  for (const [i, dx] of [[0, x0 + 24], [1, x0 + 50 + dw]] as const) {
    const y = cabinetTop + 52;
    const h = cabinetBottom - cabinetTop - 100;
    c.fillStyle = 'rgba(0,0,0,.5)';
    c.fillRect(dx - 3, y - 3, dw + 6, h + 6);
    wood(c, dx, y, dw, h, [104, 69, 44], 20 + i * 7);
    c.strokeStyle = 'rgba(255,214,160,.13)';
    c.lineWidth = 2;
    c.strokeRect(dx + 1, y + 1, dw - 2, h - 2);
    c.strokeStyle = 'rgba(0,0,0,.3)';
    c.strokeRect(dx + 34, y + 34, dw - 68, h - 68);
    c.strokeStyle = 'rgba(255,214,160,.07)';
    c.strokeRect(dx + 37, y + 37, dw - 74, h - 74);
    const px = i ? dx + 20 : dx + dw - 20;
    const b = c.createLinearGradient(px - 4, 0, px + 5, 0);
    b.addColorStop(0, '#6a4c1e');
    b.addColorStop(0.4, '#e6c77c');
    b.addColorStop(1, '#5a3e16');
    c.fillStyle = b;
    c.fillRect(px - 4, y + 60, 8, 74);
  }
  // Tank light falling down the cabinet front and pooling on the floor.
  c.globalCompositeOperation = 'lighter';
  const spill = c.createLinearGradient(0, cabinetTop, 0, cabinetTop + 230);
  spill.addColorStop(0, land ? 'rgba(120,86,40,.42)' : 'rgba(40,110,110,.42)');
  spill.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = spill;
  c.fillRect(x0, cabinetTop, w, 230);
  const pool = c.createRadialGradient(cx, cabinetBottom + 40, 10, cx, cabinetBottom + 40, 760);
  pool.addColorStop(0, land ? 'rgba(70,50,24,.3)' : 'rgba(18,66,70,.32)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = pool;
  c.fillRect(ROOM.x, cabinetBottom, ROOM.w, 700);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(o.left, o.top, o.right - o.left, o.bottom - o.top - 6);
}

/** Places the room picture. Dim it with setTint when the tank lights are off. */
export function addRoom(scene: Phaser.Scene, o: Opening, land: boolean): Phaser.GameObjects.Image {
  const key = land ? 'tank-room-land' : 'tank-room';
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, Math.round(ROOM.w * S), Math.round(ROOM.h * S))!;
    paint(t.getContext(), o, land);
    t.refresh();
    t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  return scene.add.image(ROOM.x, ROOM.y, key).setOrigin(0, 0).setDisplaySize(ROOM.w, ROOM.h).setDepth(39.8);
}
