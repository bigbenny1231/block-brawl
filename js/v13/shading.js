// Bake a small amount of ambient occlusion into each rigid costume part. It
// follows moving limbs, works on Low, and adds no texture or render pass.
const cache = new Map();

function occlusion(meshes, cell) {
  const occupied = new Set(), samples = new Map();
  const key = (x, y, z) => (x + 128) * 65536 + (y + 128) * 256 + z + 128;
  function mark(x, y, z) { occupied.add(key(Math.floor(x), Math.floor(y), Math.floor(z))); }
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position.array;
    for (let i = 0; i < pos.length; i += 9) {
      const ax = pos[i] / cell, ay = pos[i + 1] / cell, az = pos[i + 2] / cell;
      const bx = pos[i + 3] / cell - ax, by = pos[i + 4] / cell - ay, bz = pos[i + 5] / cell - az;
      const cx = pos[i + 6] / cell - ax, cy = pos[i + 7] / cell - ay, cz = pos[i + 8] / cell - az;
      const count = Math.min(32, Math.max(1, Math.ceil(Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz)))));
      for (let j = 0; j <= count; j++) for (let k = 0; k <= count - j; k++) {
        mark(ax + (bx * j + cx * k) / count, ay + (by * j + cy * k) / count, az + (bz * j + cz * k) / count);
      }
    }
  }
  return meshes.map(mesh => {
    const pos = mesh.geometry.attributes.position.array, normals = mesh.geometry.attributes.normal.array;
    const shade = new Uint8Array(pos.length / 3);
    for (let i = 0; i < shade.length; i++) {
      const j = i * 3, nx = normals[j], ny = normals[j + 1], nz = normals[j + 2];
      const px = pos[j] / cell + nx * 1.15, py = pos[j + 1] / cell + ny * 1.15, pz = pos[j + 2] / cell + nz * 1.15;
      const sample = key(Math.floor(px), Math.floor(py), Math.floor(pz)) * 512 +
        (Math.round(nx * 2) + 2) * 64 + (Math.round(ny * 2) + 2) * 8 + Math.round(nz * 2) + 2;
      let value = samples.get(sample);
      if (value === undefined) {
        let blocked = 0;
        // Ignore probes pointing back into this surface.
        for (const [dx, dy, dz] of PROBES) {
          if (dx * nx + dy * ny + dz * nz < -0.05) continue;
          if (occupied.has(key(Math.floor(px + dx * 1.8), Math.floor(py + dy * 1.8), Math.floor(pz + dz * 1.8)))) blocked += 1;
          else if (occupied.has(key(Math.floor(px + dx * 3.4), Math.floor(py + dy * 3.4), Math.floor(pz + dz * 3.4)))) blocked += 0.45;
        }
        value = Math.round(255 * (1 - Math.min(0.34, blocked * 0.058)));
        samples.set(sample, value);
      }
      shade[i] = value;
    }
    return shade;
  });
}
const PROBES = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[0.58,0.58,0.58],[-0.58,0.58,0.58],[0.58,0.58,-0.58],[-0.58,0.58,-0.58]];

export function shadeCostume(rig, id) {
  // The model builders reuse vertex order across palettes. Leave hats and
  // emissive trim alone and reuse just the scalar weights across matches.
  const parts = [rig.torso, rig.head.children[0], rig.armL.children[0], rig.armR.children[0],
    rig.legL.children[0], rig.legR.children[0], rig.weapon.children[0], rig.cape?.children[0]];
  parts.forEach((part, index) => {
    const meshes = part?.children.filter(o => o.isMesh && o.material !== rig.mats.glow);
    if (!meshes?.length) return;
    const name = id + '/' + index;
    let weights = cache.get(name);
    if (!weights || weights.length !== meshes.length || meshes.some((m, i) => m.geometry.attributes.color.count !== weights[i].length)) {
      weights = occlusion(meshes, rig.h / 42); cache.set(name, weights);
    }
    meshes.forEach((mesh, i) => {
      const colors = mesh.geometry.attributes.color.array, weight = weights[i];
      for (let j = 0; j < weight.length; j++) {
        const v = weight[j] / 255;
        colors[j * 3] *= v; colors[j * 3 + 1] *= v; colors[j * 3 + 2] *= 0.12 + 0.88 * v;
      }
    });
  });
}
