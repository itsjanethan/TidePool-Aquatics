import { clamp01 } from '../../core/math';
import backdrop from './biomes.webp';
import * as T from 'three';
import { Rng } from '../../core/rng';
import { getDecor } from '../../data/catalog';
import type { TankState } from '../../sim/types';
import { oval, skin, surface, tau, thread, type Point } from './form';

// Keep the viewing tank in physical layers. One unit is a tenth of the tank length.
export function habitat(scene: T.Scene, tank: TankState) {
  const marine = tank.waterType === 'marine',
    dry = tank.habitat === 'terrarium',
    land = !!tank.habitat;
  const rng = new Rng(712),
    range = (a: number, b: number) => rng.range(a, b);
  const water = new T.Color(marine ? 0x0a4872 : dry ? 0x936540 : land ? 0x264633 : 0x105357);
  scene.background = water;
  const haze = (scene.fog = new T.Fog(water, 9.65, 15.5));
  const sky = new T.HemisphereLight(marine ? 0xbdefff : 0xf2ffff, dry ? 0xf2ab68 : 0x76a5ad, 1.55);
  const sun = new T.DirectionalLight(dry ? 0xffdda4 : 0xfff6de, 2.15);
  sun.position.set(-4, 7, 4);
  const rim = new T.DirectionalLight(marine ? 0x629aff : 0x81f8ff, 1.8);
  rim.position.set(3, 3, -4);
  scene.add(sun, rim, sky);
  const atlas = new T.TextureLoader().load(backdrop);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.minFilter = T.LinearFilter;
  atlas.generateMipmaps = false;
  const gradient = new T.MeshBasicMaterial({ map: atlas, fog: false });
  const bg = new T.Mesh(new T.PlaneGeometry(1, 1), gradient);
  bg.position.z = -5;
  scene.add(bg);
  const u0 = marine || dry ? 0.5 : 0,
    v0 = land ? 0 : 0.5;
  const vein = document.createElement('canvas');
  vein.width = 256;
  vein.height = 128;
  const vc = vein.getContext('2d')!;
  const wash = vc.createLinearGradient(0, 0, 256, 0);
  wash.addColorStop(0, '#30402a');
  wash.addColorStop(0.58, '#a6bb80');
  wash.addColorStop(1, '#ecdf9a');
  vc.fillStyle = wash;
  vc.fillRect(0, 0, 256, 128);
  vc.strokeStyle = 'rgba(233,255,192,.55)';
  vc.lineWidth = 2;
  vc.beginPath();
  vc.moveTo(0, 64);
  vc.lineTo(256, 64);
  vc.stroke();
  vc.lineWidth = 0.7;
  for (let i = 0; i < 250; i++) {
    vc.strokeStyle = i % 2 ? 'rgba(226,242,152,.31)' : 'rgba(21,46,14,.49)';
    vc.beginPath();
    const x = range(-50, 250);
    vc.moveTo(x, 64);
    vc.quadraticCurveTo(x + 16, 64, x + 49, i % 3 === 0 ? 0 : 128);
    vc.stroke();
  }
  const leafTexture = new T.CanvasTexture(vein);
  const floor = skin(dry ? 0xd28343 : /sand/.test(tank.substrateId) || marine ? 0xe0cfaa : land ? 0x4e3323 : 0x52493b, 4);
  const sand = document.createElement('canvas');
  sand.width = sand.height = 512;
  const ctx = sand.getContext('2d')!;
  ctx.fillStyle = '#aaa';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24000; i++) {
    const c = rng.int(75, 255);
    ctx.fillStyle = 'rgb(' + c + ',' + c + ',' + c + ')';
    ctx.beginPath();
    ctx.arc(512 * rng.next(), 512 * rng.next(), range(0.5, 3.6), 0, tau);
    ctx.fill();
  }
  const gravel = new T.CanvasTexture(sand);
  gravel.wrapS = gravel.wrapT = T.RepeatWrapping;
  gravel.repeat.set(9, 4);
  floor.map = floor.bumpMap = gravel;
  floor.bumpScale = 0.012;
  // A continuous lip keeps side-on views and portrait framing inside the bed.
  const bed = surface(scene, floor, 120, 54, (u, v) => [
    (u - 0.5) * 28,
    -2.33 + 0.038 * Math.cos(u * 57 + v * 6) + 0.07 * (1 - v) + range(-0.005, 0.005) - Math.max(0, v - 0.83) ** 2 * 470,
    v * 9 - 4.5,
  ]);
  const paint: number[] = [];
  for (let i = 0; i <= 120; i++)
    for (let j = 0; j <= 54; j++) {
      const k = j / 54,
        f = clamp01((k - 0.1) * 3.3) * (0.9 + 0.25 * Math.sin(i * 0.7 + j * 0.2)) * (1 - 0.88 * clamp01((k - 0.83) * 13));
      paint.push(f, f, f, clamp01((k - 0.18) * 4));
    }
  bed.geometry.setAttribute('color', new T.Float32BufferAttribute(paint, 4));
  floor.vertexColors = true;
  floor.transparent = true;
  floor.depthWrite = true;
  floor.fog = false;
  bed.renderOrder = -3;
  const gravelBits = new T.InstancedMesh(new T.IcosahedronGeometry(0.022, 0), skin(0xffffff, 8), 2500);
  for (let i = 0; i < gravelBits.count; i++) {
    const x = range(-5.7, 5.7),
      z = range(-1.9, 2.98),
      u = x / 28 + 0.5,
      v = (z + 4.5) / 9;
    const m = new T.Matrix4().makeScale(range(0.45, 2.5), range(0.45, 1.45), range(0.6, 1.8));
    gravelBits.setMatrixAt(i, m.setPosition(x, -2.327 + 0.038 * Math.cos(u * 57 + v * 6) + 0.07 * (1 - v), z));
    gravelBits.setColorAt(i, floor.color.clone().multiplyScalar(range(0.2, 2.8)));
  }
  scene.add(gravelBits);
  const sway: T.Group[] = [];
  const bark = skin(0x593d28, 6),
    rock = skin(marine ? 0x735779 : dry ? 0xbf7242 : 0x605e50, 7);
  rock.bumpMap = gravel;
  rock.bumpScale = 0.08;
  bark.map = gravel;
  bark.bumpMap = gravel;
  bark.bumpScale = 0.06;
  rock.map = gravel;
  const stone = (x: number, y: number, z: number, r: number) => {
    const g = new T.IcosahedronGeometry(1, 3),
      pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i),
        b = pos.getY(i),
        c = pos.getZ(i),
        f = 1 + 0.17 * Math.sin(a * 6 + b * 4) * Math.cos(c * 7) + 0.04 * Math.sin(b * 23 + a * 19);
      pos.setXYZ(i, a * f, b * f, c * f);
    }
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, rock);
    mesh.position.set(x, y, z);
    mesh.scale.set(r, r * 0.81, r * 0.76);
    mesh.rotation.y = x;
    scene.add(mesh);
  };
  for (const d of tank.decor) {
    const def = getDecor(d.defId),
      x = (d.x - 0.5) * 10,
      z = (d.layer - 1) * 1.39 - 0.44,
      y = -2.36;
    const size = Math.max(0.12, d.size),
      w = def.width * 0.022 * size,
      h = Math.min(4.65, def.height * 0.026 * size);
    if (def.kind === 'plant') {
      const group = new T.Group();
      group.position.set(x, y, z);
      scene.add(group);
      sway.push(group);
      const grass = /grass|vallis|sword|fern|hornwort/.test(d.defId);
      for (let j = 0; j < 15; j++) {
        const a = j * 2.4,
          len = h * range(0.44, 1.16),
          bend = range(0.24, 0.98) * w,
          span = w * (grass ? 0.055 : 0.15) * range(0.6, 1.25);
        const mat = skin(
          new T.Color().setHSL(
            d.health < 0.5 ? 0.105 : d.defId === 'bromeliad' && j < 6 ? 0.99 : range(0.205, 0.338),
            range(0.45, 0.81),
            range(0.16, 0.39),
          ),
          14,
        );
        mat.map = leafTexture;
        mat.bumpMap = leafTexture;
        mat.bumpScale = 0.009;
        const leaf = surface(group, mat, 12, 6, (u, v) => {
          const edge = (v - 0.5) * 2,
            arch = Math.sin(u * Math.PI) ** (grass ? 0.91 : 0.68);
          return [
            u * u * bend + Math.sin(u * 5) * 0.05,
            len * u - bend * u ** 3 * 0.37 + Math.abs(edge) * span * arch * 0.28,
            edge * span * arch,
          ];
        });
        leaf.rotation.y = a;
        leaf.rotation.x = range(-0.19, 0.19);
      }
    } else if (def.kind === 'wood') {
      for (let j = 0; j < 5; j++) {
        const direction = (d.flip ? -1 : 1) * (j % 2 ? -0.65 : 1),
          end = x + w * direction * range(0.6, 1.38);
        const mid: Point = [x + 0.23 * direction, y + h * 0.48, z + range(-0.22, 0.22)],
          tip: Point = [end, y + h * range(0.8, 1.75), z + range(-0.4, 0.4)];
        const curve = new T.CatmullRomCurve3([new T.Vector3(x, y, z), new T.Vector3(...mid), new T.Vector3(...tip)]);
        surface(scene, bark, 24, 10, (u, v) => {
          const q = curve.getPoint(u),
            r = (0.22 * (1 - u) ** 2 + 0.018) * (1 + 0.17 * Math.cos(v * tau * 4 + u * 12));
          return [q.x + r * Math.cos(v * tau), q.y, q.z + r * Math.sin(v * tau)];
        });
        for (let s = 0; s < 3; s++)
          thread(
            scene,
            bark,
            0.012,
            tip,
            [end + 0.14 * s, tip[1] + 0.18, z],
            [end + 0.36 * (s - 1), tip[1] + range(0.3, 0.7), z + 0.2 * s],
          );
      }
    } else if (def.coral) {
      const c = def.coral,
        base = skin(new T.Color(c.colours.base).lerp(new T.Color(0xffffff), d.bleach ?? 0)),
        tip = skin(c.colours.tip);
      tip.emissive.set(c.colours.glow);
      tip.emissiveIntensity = 0.29 * d.health;
      const group = new T.Group();
      group.position.set(x, y, -1.3 + d.layer * 0.45);
      scene.add(group);
      sway.push(group);
      const lift = (2 - d.layer) * 0.39;
      if (lift) stone(x, y + lift * 0.36, group.position.z, lift * 0.83);
      for (let j = 0; j < 15; j++) {
        const a = j * 2.4,
          r = w * 0.48 * Math.sqrt(j / 15),
          dx = r * Math.cos(a),
          dz = r * Math.sin(a),
          dy = lift + h * range(0.53, 1.1);
        if (['plate', 'leather', 'mushroom'].includes(c.form)) {
          if (j < 6) oval(group, base, [dx, lift + ((j + 1) * h) / 7, dz], [w * 0.38, h * 0.079, w * 0.36]);
        } else {
          thread(group, base, w * 0.041, [0, lift, 0], [dx * 0.87, lift + 0.27 * h, dz], [dx, dy, dz]);
          oval(group, tip, [dx, dy, dz], [w * 0.074, w * 0.071, w * 0.074]);
        }
      }
    } else if (def.cave) {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 7;
        stone(x + 0.43 * w * Math.cos(a), y + h * 0.68 * Math.sin(a), z, w * range(0.19, 0.29));
      }
    } else stone(x, y + 0.25 * h, z, w * 0.55);
  }
  if (tank.habitat === 'paludarium') {
    const pool = skin(0x1f9799);
    pool.transparent = true;
    pool.opacity = 0.38;
    surface(scene, pool, 32, 8, (u, v) => [u * 11 - 5.5, -1.21 + 0.018 * Math.sin(u * 40 + v * 4), v * 5 - 2.5]);
  }
  const particles = new T.BufferGeometry(),
    dots = [];
  for (let i = 0; i < 540; i++) dots.push(range(-6, 6), range(-2.4, 3), range(-3, 2));
  particles.setAttribute('position', new T.Float32BufferAttribute(dots, 3));
  const drift = new T.Points(
    particles,
    new T.PointsMaterial({ color: 0xc7fdf9, size: 1.6, transparent: true, opacity: 0.29, sizeAttenuation: false }),
  );
  scene.add(drift);
  return (time: number, nightVision: boolean, cam: T.OrthographicCamera) => {
    const width = cam.right * 2,
      height = cam.top * 2;
    bg.scale.set(width * 1.01, height * 1.02, 1);
    bg.position.set(cam.position.x, cam.position.y - 1.06, -5);
    const visible = Math.min(0.496, Math.max(0.2, width * 0.0465), ((0.496 * width) / height) * 0.86);
    const high = Math.min(0.496, ((visible * height) / width) * 1.52);
    atlas.repeat.set(visible, high);
    atlas.offset.set(
      u0 + 0.25 - visible * 0.5 + ((0.496 - visible) * cam.position.x) / 12,
      v0 + 0.25 - high * 0.5 + ((0.496 - high) * (cam.position.y - 0.71)) / 6,
    );

    const power = tank.lightOn || nightVision ? 1 : 0.145;
    gradient.color.setScalar(power);
    sky.intensity = 1.67 * power;
    sun.intensity = 2.38 * power;
    rim.intensity = 1.65 * power;
    haze.far = 15.5 - 2 * tank.algae - 1.6 * tank.glassDirt;
    drift.position.x = 0.19 * Math.sin(time * 0.27);
    drift.position.y = 0.14 * Math.cos(time * 0.4);
    sway.forEach((g, i) => (g.rotation.z = 0.043 * Math.sin(time * 0.74 + i)));
  };
}
