import * as T from 'three';
import type { RGB } from '../../sim/phenotype';

export type Point = [number, number, number];
export type Motion = (time: number, speed: number) => void;
export const rgb = (c: RGB) => new T.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, T.SRGBColorSpace);
export const tau = 2 * Math.PI;
export const skin = (color: T.ColorRepresentation, shine = 24) =>
  new T.MeshPhongMaterial({ color, shininess: shine, specular: 0x252929, side: T.DoubleSide });

export function oval(root: T.Object3D, mat: T.Material, pos: Point, r: Point) {
  const m = new T.Mesh(new T.SphereGeometry(1, 16, 12), mat);
  m.position.set(...pos);
  m.scale.set(...r);
  root.add(m);
  return m;
}
export function thread(root: T.Object3D, mat: T.Material, r: number, ...points: Point[]) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const mesh = new T.Mesh(new T.TubeGeometry(curve, 12, r, 6, false), mat);
  root.add(mesh);
  return mesh;
}
// u and v run along and across a parametric surface. UVs can follow
// anatomy independently of tessellation (e.g. pigment on rounded flanks).
export function surface(
  root: T.Object3D,
  mat: T.Material,
  n: number,
  m: number,
  point: (u: number, v: number) => Point,
  uv = (u: number, v: number) => [u, v],
) {
  const g = new T.BufferGeometry(),
    xyz: number[] = [],
    coords: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      const u = i / n,
        v = j / m;
      xyz.push(...point(u, v));
      coords.push(...uv(u, v));
      if (i < n && j < m) {
        const k = i * (m + 1) + j,
          b = k + m + 1;
        idx.push(k, b, k + 1, b, b + 1, k + 1);
      }
    }
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, mat);
  root.add(mesh);
  return mesh;
}
export function release(root: T.Object3D) {
  const materials = new Set<T.Material>();
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points) {
      o.geometry.dispose();
      for (const mat of [o.material].flat()) materials.add(mat);
    }
  });
  for (const mat of materials) {
    if ('map' in mat && mat.map instanceof T.Texture) mat.map.dispose();
    mat.dispose();
  }
  root.removeFromParent();
}
export function eyes(root: T.Group, pos: Point, r: number, iris: T.Color, slit = false) {
  const glass = skin(0x040911, 100),
    rim = skin(iris, 65),
    flash = new T.MeshBasicMaterial({ color: 0xf4ffff });
  for (const s of [-1, 1]) {
    const [x, y, z] = pos;
    oval(root, rim, [x, y, s * z], [r, r, r * 0.59]);
    oval(root, glass, [x + r * 0.09, y, s * (z + 0.31 * r)], [r * (slit ? 0.22 : 0.67), r * 0.72, r * 0.47]);
    oval(root, flash, [x + r * 0.29, y + r * 0.39, s * (z + 0.69 * r)], [r * 0.13, r * 0.13, r * 0.06]);
  }
}
