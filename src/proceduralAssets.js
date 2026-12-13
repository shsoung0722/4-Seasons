// Procedural assets for the Spring Night Cherry Blossom WebGL2 scene:
// - Gentle rolling spring meadow terrain (height+normal, grass albedo, roughness, pink-lit lightmap)
// - Grounded 3D cherry blossom tree (sculpted branching dark-bark trunk + multi-tier glowing blossom clouds)
// - 45,000 instanced 3D swaying grass blades distributed across the visible meadow frustum
// - Sakura radial glow halo, skybox cube, fullscreen triangle, particle VBOs

function hash2(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Deterministic PRNG (Mulberry32) so tree & meadow look artfully composed every load
function createRNG(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tileNoise(x, y, period) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);

  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);

  return (a + (b - a) * u) + ((c - a) + (a - b - c + d) * u) * v;
}

function tileFbm(u, v, basePeriod, octaves, lacunarity = 2, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let freq = basePeriod;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u * freq, v * freq, freq);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return sum / norm;
}

export const TERRAIN_SCALE = 24.0;
export const TERRAIN_OFFSET_Y = -1.0;
export const TERRAIN_OFFSET_Z = 0.0;

// ---------------------------------------------------------------------------
// 1. Gentle Rolling 360° Spring Meadow Terrain Maps (512x512)
// ---------------------------------------------------------------------------
export function generateTerrainMaps(size = 512) {
  const heights = new Float32Array(size * size);

  // Terrain world transform: pos * 24 + (0, -1, 0)
  // Cherry Tree rooted squarely at world (0, groundY, 0) => local (0, h, 0)
  // Rolling hills encircle the meadow evenly in all 360° for full orbit viewing
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const lz = v * 2 - 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const lx = u * 2 - 1;

      const r = Math.hypot(lx, lz);
      // Graceful 360° surrounding meadow rim hills clamped smoothly inside unit circle so corners never crease
      const rimFactor = Math.min(1.0, Math.max(0, (r - 0.34) / 0.56));
      const surroundingHills = Math.pow(rimFactor, 2.0) * 0.135
        * (0.82 + 0.18 * Math.sin(Math.atan2(lz, lx) * 3.0 + 0.6));

      // Gentle central grassy knoll cradling the cherry blossom tree at (0, 0)
      const knoll = Math.exp(-(r * r) * 22.0) * 0.038;

      // Smooth rolling organic meadow undulations
      const rolling = (tileFbm(u, v, 4, 4, 2, 0.48) - 0.5) * 0.048;
      const softTufts = (tileFbm(u, v, 24, 3, 2, 0.5) - 0.5) * 0.005;

      heights[y * size + x] = -0.072 + surroundingHills + knoll + rolling + softTufts;
    }
  }

  const heightMapRGBA = new Float32Array(size * size * 4);
  const lightMapRGBA = new Uint8Array(size * size * 4);
  const albedoRGBA = new Uint8Array(size * size * 4);
  const roughnessRGBA = new Uint8Array(size * size * 4);

  const cellSpan = 2.0 / size;
  const skyDir = [0.42, 0.34, 0.841];
  const treeBaseY = sampleTerrainWorldY(heights, size, 0, 0);
  const crownLightPos = [0, treeBaseY + 2.65, 0];

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    const v = y / size;
    const wz = (v * 2 - 1) * TERRAIN_SCALE + TERRAIN_OFFSET_Z;

    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const u = x / size;
      const wx = (u * 2 - 1) * TERRAIN_SCALE;

      const idx = y * size + x;
      const h = heights[idx];
      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      let nx = -(hR - hL) / (2 * cellSpan);
      let ny = 1.0;
      let nz = -(hU - hD) / (2 * cellSpan);
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;

      heightMapRGBA[idx * 4 + 0] = nx;
      heightMapRGBA[idx * 4 + 1] = ny;
      heightMapRGBA[idx * 4 + 2] = nz;
      heightMapRGBA[idx * 4 + 3] = h;

      const wy = h * TERRAIN_SCALE + TERRAIN_OFFSET_Y;

      // Soft meadow AO + moonlight sky channel (.r)
      const skyDot = Math.max(0, nx * skyDir[0] + ny * skyDir[1] + nz * skyDir[2]);
      const trunkDist = Math.hypot(wx, wz);
      const trunkShadow = 0.55 + 0.45 * Math.min(1.0, trunkDist / 1.4);
      const skyBake = Math.min(1.0, (0.36 + 0.48 * skyDot + 0.16 * Math.max(0, ny)) * trunkShadow);

      // Warm rosy-pink canopy glow cast onto the meadow beneath the cherry tree (.g & .b)
      const ldx = crownLightPos[0] - wx;
      const ldy = crownLightPos[1] - wy;
      const ldz = crownLightPos[2] - wz;
      const lDist = Math.hypot(ldx, ldy, ldz) || 1;
      const lDot = Math.max(0, (nx * ldx + ny * ldy + nz * ldz) / lDist);
      const crownAtt = 1.0 / (1.0 + (lDist * lDist) / 22.0);
      const treeBake = Math.min(1.0, (lDot * 0.72 + 0.28) * crownAtt * 2.15);

      lightMapRGBA[idx * 4 + 0] = Math.round(skyBake * 255);
      lightMapRGBA[idx * 4 + 1] = Math.round(treeBake * 255);
      lightMapRGBA[idx * 4 + 2] = Math.round(treeBake * 255);
      lightMapRGBA[idx * 4 + 3] = 255;

      // Lush nocturnal spring grass meadow albedo (sampled tiled at vUV * 6)
      const grassPatch = tileFbm(u, v, 10, 4, 2, 0.55);
      const grassFine = tileFbm(u + 0.41, v + 0.23, 32, 3, 2, 0.55);
      const rCol = 0.08 + 0.09 * grassPatch + 0.04 * grassFine;
      const gCol = 0.17 + 0.16 * grassPatch + 0.07 * grassFine;
      const bCol = 0.10 + 0.07 * grassPatch + 0.03 * grassFine;

      albedoRGBA[idx * 4 + 0] = Math.min(255, Math.round(rCol * 255));
      albedoRGBA[idx * 4 + 1] = Math.min(255, Math.round(gCol * 255));
      albedoRGBA[idx * 4 + 2] = Math.min(255, Math.round(bCol * 255));
      albedoRGBA[idx * 4 + 3] = 255;

      // Soft matte grass roughness (slightly dewy variation)
      const rough = Math.max(0.55, Math.min(0.96, 0.72 + 0.22 * (1.0 - grassFine)));
      const roughByte = Math.round(rough * 255);
      roughnessRGBA[idx * 4 + 0] = roughByte;
      roughnessRGBA[idx * 4 + 1] = roughByte;
      roughnessRGBA[idx * 4 + 2] = roughByte;
      roughnessRGBA[idx * 4 + 3] = 255;
    }
  }

  return { size, heights, heightMapRGBA, lightMapRGBA, albedoRGBA, roughnessRGBA, treeBaseY };
}

export function sampleTerrainWorldY(heights, size, wx, wz, floorDrop = 0) {
  const lx = wx / TERRAIN_SCALE;
  const lz = (wz - TERRAIN_OFFSET_Z) / TERRAIN_SCALE;
  const u = lx * 0.5 + 0.5;
  const v = lz * 0.5 + 0.5;
  if (u < 0 || u > 1 || v < 0 || v > 1) return -2.5;
  const fx = u * (size - 1);
  const fy = v * (size - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(x0 + 1, size - 1);
  const y1 = Math.min(y0 + 1, size - 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const h00 = heights[y0 * size + x0];
  const h10 = heights[y0 * size + x1];
  const h01 = heights[y1 * size + x0];
  const h11 = heights[y1 * size + x1];
  const h = (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
  return (h + floorDrop) * TERRAIN_SCALE + TERRAIN_OFFSET_Y;
}

// ---------------------------------------------------------------------------
// 2. Grounded 3D Cherry Blossom Tree (Sculpted Trunk + Lush Glowing Canopy)
// ---------------------------------------------------------------------------
function evalCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t, uu = u * u;
  const uuu = uu * u, ttt = tt * t;
  return [
    uuu * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + ttt * p3[0],
    uuu * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + ttt * p3[1],
    uuu * p0[2] + 3 * uu * t * p1[2] + 3 * u * tt * p2[2] + ttt * p3[2],
  ];
}

function evalCubicBezierTangent(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const ty = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  const tz = 3 * u * u * (p1[2] - p0[2]) + 6 * u * t * (p2[2] - p1[2]) + 3 * t * t * (p3[2] - p2[2]);
  const len = Math.hypot(tx, ty, tz) || 1;
  return [tx / len, ty / len, tz / len];
}

function appendCurvedBranch(pos, norm, col, idx, p0, p1, p2, p3, r0, r1, rings, radialSegs, flareBase = false) {
  const baseVert = pos.length / 3;
  // Choose initial perpendicular axis
  let prevTan = evalCubicBezierTangent(p0, p1, p2, p3, 0);
  const ref = Math.abs(prevTan[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let right = [
    prevTan[1] * ref[2] - prevTan[2] * ref[1],
    prevTan[2] * ref[0] - prevTan[0] * ref[2],
    prevTan[0] * ref[1] - prevTan[1] * ref[0],
  ];
  let rLen = Math.hypot(right[0], right[1], right[2]) || 1;
  right = [right[0] / rLen, right[1] / rLen, right[2] / rLen];

  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const center = evalCubicBezier(p0, p1, p2, p3, t);
    const tan = evalCubicBezierTangent(p0, p1, p2, p3, t);

    // Parallel transport to keep ring orientation smooth without twisting
    const dot = right[0] * tan[0] + right[1] * tan[1] + right[2] * tan[2];
    right = [right[0] - dot * tan[0], right[1] - dot * tan[1], right[2] - dot * tan[2]];
    rLen = Math.hypot(right[0], right[1], right[2]) || 1;
    right = [right[0] / rLen, right[1] / rLen, right[2] / rLen];
    const binorm = [
      tan[1] * right[2] - tan[2] * right[1],
      tan[2] * right[0] - tan[0] * right[2],
      tan[0] * right[1] - tan[1] * right[0],
    ];

    let radius = r0 + (r1 - r0) * Math.pow(t, 0.85);
    if (flareBase && t < 0.25) {
      const f = 1 - t / 0.25;
      radius *= 1 + f * f * 0.55;
    }

    for (let j = 0; j < radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const twistAng = ang + (flareBase ? t * 0.65 : t * 0.35);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Organic gnarled root buttresses at the trunk base + subtle bark swell along boughs
      const rootFlute = flareBase && t < 0.38
        ? 1 + (0.18 * Math.sin(twistAng * 5.0) + 0.08 * Math.cos(twistAng * 9.0 + 1.2)) * Math.pow(1 - t / 0.38, 1.2)
        : 1 + 0.045 * Math.sin(twistAng * 3.0 + t * 5.0);
      const nx = right[0] * ca + binorm[0] * sa;
      const ny = right[1] * ca + binorm[1] * sa;
      const nz = right[2] * ca + binorm[2] * sa;

      pos.push(center[0] + nx * radius * rootFlute, center[1] + ny * radius * rootFlute, center[2] + nz * radius * rootFlute);
      norm.push(nx, ny, nz);
      const barkTone = 0.82 + 0.18 * Math.sin(twistAng * 4.0 + t * 9.0);
      col.push(0.24 * barkTone, 0.14 * barkTone, 0.17 * barkTone, 0.0);
    }
  }

  for (let i = 0; i < rings; i++) {
    const row0 = baseVert + i * radialSegs;
    const row1 = baseVert + (i + 1) * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const jn = (j + 1) % radialSegs;
      idx.push(row0 + j, row1 + jn, row0 + jn);
      idx.push(row0 + j, row1 + j, row1 + jn);
    }
  }

  // Cap branch tip
  const tipCenter = pos.length / 3;
  const endP = evalCubicBezier(p0, p1, p2, p3, 1);
  const endT = evalCubicBezierTangent(p0, p1, p2, p3, 1);
  pos.push(endP[0], endP[1], endP[2]);
  norm.push(endT[0], endT[1], endT[2]);
  col.push(0.22, 0.13, 0.16, 0.0);
  const lastRow = baseVert + rings * radialSegs;
  for (let j = 0; j < radialSegs; j++) {
    const jn = (j + 1) % radialSegs;
    idx.push(lastRow + j, lastRow + jn, tipCenter);
  }
}

// Subdivided organic blossom puff cluster (1-level subdivided icosahedron with floral lobing)
const ICO_PHI = (1 + Math.sqrt(5)) / 2;
const BASE_ICO_VERTS = [
  [-1,  ICO_PHI, 0], [ 1,  ICO_PHI, 0], [-1, -ICO_PHI, 0], [ 1, -ICO_PHI, 0],
  [0, -1,  ICO_PHI], [0,  1,  ICO_PHI], [0, -1, -ICO_PHI], [0,  1, -ICO_PHI],
  [ ICO_PHI, 0, -1], [ ICO_PHI, 0,  1], [-ICO_PHI, 0, -1], [-ICO_PHI, 0,  1],
].map(([x, y, z]) => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
});

const BASE_ICO_FACES = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];

// Build one-level subdivided unit sphere (42 verts, 80 faces) once for lush rounded blossom clouds
const UNIT_PUFF = (() => {
  const verts = BASE_ICO_VERTS.map((v) => [...v]);
  const midCache = new Map();
  const midpoint = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (midCache.has(key)) return midCache.get(key);
    const va = verts[a], vb = verts[b];
    let mx = va[0] + vb[0], my = va[1] + vb[1], mz = va[2] + vb[2];
    const l = Math.hypot(mx, my, mz) || 1;
    const id = verts.length;
    verts.push([mx / l, my / l, mz / l]);
    midCache.set(key, id);
    return id;
  };
  const faces = [];
  for (const [a, b, c] of BASE_ICO_FACES) {
    const ab = midpoint(a, b);
    const bc = midpoint(b, c);
    const ca = midpoint(c, a);
    faces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  return { verts, faces };
})();

function appendBlossomPuff(pos, norm, col, idx, cx, cy, cz, rx, ry, rz, baseColor, emissiveWeight, seed) {
  const baseVert = pos.length / 3;
  for (let i = 0; i < UNIT_PUFF.verts.length; i++) {
    const [vx, vy, vz] = UNIT_PUFF.verts[i];
    // Organic floral billowing bumps so puffs read as soft cherry blossom clusters rather than spheres
    const bump = 1.0
      + 0.16 * Math.sin(vx * 5.2 + seed) * Math.cos(vy * 4.8 + seed * 1.7)
      + 0.10 * Math.cos(vz * 6.1 - seed * 2.3);
    const px = cx + vx * rx * bump;
    const py = cy + vy * ry * bump;
    const pz = cz + vz * rz * bump;
    pos.push(px, py, pz);

    // Outward normal weighted slightly upward for soft canopy bounce
    let nx = vx / rx, ny = vy / ry + 0.15, nz = vz / rz;
    const nl = Math.hypot(nx, ny, nz) || 1;
    norm.push(nx / nl, ny / nl, nz / nl);

    // Subtle vertical color gradient across each puff (richer pink underneath, luminous white-pink on top)
    const topBlend = Math.max(0, Math.min(1, vy * 0.5 + 0.55));
    const r = baseColor[0] * (0.78 + 0.28 * topBlend);
    const g = baseColor[1] * (0.70 + 0.38 * topBlend);
    const b = baseColor[2] * (0.76 + 0.30 * topBlend);
    const em = emissiveWeight * (0.65 + 0.45 * topBlend);
    col.push(Math.min(1.15, r), Math.min(1.15, g), Math.min(1.15, b), em);
  }
  for (const [a, b, c] of UNIT_PUFF.faces) {
    idx.push(baseVert + a, baseVert + b, baseVert + c);
  }
}

export function createCherryBlossomTreeData() {
  const rand = createRNG(20260412);
  const pos = [];
  const norm = [];
  const col = [];
  const idx = [];

  // 1. Primary sculpted curved trunk (y = 0 at soil base -> forks around y = 1.65)
  const trunkP0 = [0.0, -0.18, 0.0];
  const trunkP1 = [0.06, 0.55, 0.04];
  const trunkP2 = [-0.14, 1.18, -0.05];
  const trunkP3 = [-0.06, 1.68, 0.02];
  appendCurvedBranch(pos, norm, col, idx, trunkP0, trunkP1, trunkP2, trunkP3, 0.31, 0.20, 14, 12, true);

  // Gnarled exposed surface roots anchoring organically into the grassy knoll
  for (let r = 0; r < 7; r++) {
    const ang = (r / 7) * Math.PI * 2 + 0.25 + (rand() - 0.5) * 0.22;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const swayA = ang + (r % 2 === 0 ? 0.28 : -0.24);
    const c2 = Math.cos(swayA), s2 = Math.sin(swayA);
    const reach = 0.78 + rand() * 0.34;
    appendCurvedBranch(
      pos, norm, col, idx,
      [ca * 0.14, 0.28, sa * 0.14],
      [ca * 0.38, 0.10, sa * 0.38],
      [c2 * (reach * 0.72), -0.04, s2 * (reach * 0.72)],
      [c2 * reach, -0.24, s2 * reach],
      0.135, 0.028, 7, 7, false
    );
  }

  // Track blossom anchor points along boughs and twigs
  const blossomAnchors = [];

  // 2. Five graceful spreading primary boughs creating an iconic wide sakura umbrella silhouette
  // Note: Camera looks from -Z toward +Z, so +X is screen-left and -X is screen-right
  const mainBoughs = [
    // Wide screen-left weeping-arch bough
    {
      startT: 0.86,
      p1: [0.55, 2.05, 0.15],
      p2: [1.55, 2.55, 0.28],
      p3: [2.45, 2.38, 0.35],
      r0: 0.15, r1: 0.048,
      subCount: 4,
    },
    // Wide screen-right sweeping bough (slightly higher for natural asymmetry)
    {
      startT: 0.90,
      p1: [-0.65, 2.20, -0.12],
      p2: [-1.62, 2.85, -0.22],
      p3: [-2.52, 2.68, -0.25],
      r0: 0.145, r1: 0.045,
      subCount: 4,
    },
    // Tall central-left crown leader
    {
      startT: 0.98,
      p1: [0.15, 2.35, -0.20],
      p2: [0.48, 3.25, -0.45],
      p3: [0.75, 3.85, -0.35],
      r0: 0.135, r1: 0.042,
      subCount: 4,
    },
    // Front-leaning graceful bough (adds 3D depth toward viewer)
    {
      startT: 0.88,
      p1: [-0.15, 2.10, -0.58],
      p2: [-0.45, 2.68, -1.25],
      p3: [-0.88, 2.82, -1.78],
      r0: 0.12, r1: 0.038,
      subCount: 3,
    },
    // Back-right crown bough (fills upper silhouette behind center)
    {
      startT: 0.94,
      p1: [-0.28, 2.30, 0.45],
      p2: [-0.72, 3.15, 1.05],
      p3: [-1.05, 3.68, 1.48],
      r0: 0.125, r1: 0.04,
      subCount: 3,
    },
    // Lower graceful side accent branch on left-front
    {
      startT: 0.72,
      p1: [0.42, 1.72, -0.32],
      p2: [1.18, 2.02, -0.82],
      p3: [1.82, 1.92, -1.12],
      r0: 0.095, r1: 0.03,
      subCount: 2,
    },
    // Rear-left graceful bough so 360° back-view silhouette is equally rich and sculptural
    {
      startT: 0.84,
      p1: [0.46, 2.05, 0.52],
      p2: [1.12, 2.75, 1.18],
      p3: [1.72, 2.65, 1.62],
      r0: 0.115, r1: 0.036,
      subCount: 3,
    },
  ];

  for (const b of mainBoughs) {
    const p0 = evalCubicBezier(trunkP0, trunkP1, trunkP2, trunkP3, b.startT);
    appendCurvedBranch(pos, norm, col, idx, p0, b.p1, b.p2, b.p3, b.r0, b.r1, 10, 9, false);

    // Add blossom cluster anchor at main bough tip
    blossomAnchors.push({ pos: b.p3, radius: 0.78 });

    // Secondary branches fanning outward & upward from each main bough
    for (let s = 0; s < b.subCount; s++) {
      const st = 0.42 + (s / b.subCount) * 0.52;
      const sp0 = evalCubicBezier(p0, b.p1, b.p2, b.p3, st);
      const side = (s % 2 === 0 ? 1 : -1);
      const spreadAng = Math.atan2(b.p3[2], b.p3[0]) + side * (0.55 + rand() * 0.45);
      const len = 0.75 + rand() * 0.65;
      const lift = 0.32 + rand() * 0.55;
      const dx = Math.cos(spreadAng) * len;
      const dz = Math.sin(spreadAng) * len;

      const sp1 = [sp0[0] + dx * 0.35, sp0[1] + lift * 0.55, sp0[2] + dz * 0.35];
      const sp2 = [sp0[0] + dx * 0.75, sp0[1] + lift * 0.95, sp0[2] + dz * 0.75];
      const sp3 = [sp0[0] + dx, sp0[1] + lift * 0.85, sp0[2] + dz];
      appendCurvedBranch(pos, norm, col, idx, sp0, sp1, sp2, sp3, b.r0 * 0.48, 0.018, 6, 6, false);

      blossomAnchors.push({ pos: sp2, radius: 0.65 + rand() * 0.22 });
      blossomAnchors.push({ pos: sp3, radius: 0.72 + rand() * 0.25 });

      // Fine tertiary twigs + delicate lightweight 4th-level silhouette tips
      for (let tw = 0; tw < 2; tw++) {
        const twT = 0.50 + tw * 0.38;
        const tp0 = evalCubicBezier(sp0, sp1, sp2, sp3, twT);
        const twAng = spreadAng + (tw === 0 ? 0.65 : -0.65) + (rand() - 0.5) * 0.3;
        const twLen = 0.45 + rand() * 0.36;
        const tp3 = [
          tp0[0] + Math.cos(twAng) * twLen,
          tp0[1] + 0.16 + rand() * 0.36,
          tp0[2] + Math.sin(twAng) * twLen,
        ];
        const tp1 = [(tp0[0] + tp3[0]) * 0.5, tp0[1] + 0.20, (tp0[2] + tp3[2]) * 0.5];
        appendCurvedBranch(pos, norm, col, idx, tp0, tp1, tp1, tp3, 0.026, 0.010, 4, 5, false);
        blossomAnchors.push({ pos: tp3, radius: 0.55 + rand() * 0.25 });

        // Lightweight 4th-level fine twigs (only 3 rings x 4 sides = ~24 tris each, gorgeous in Winter & close-up!)
        for (let ft = 0; ft < 2; ft++) {
          const ftT = 0.55 + ft * 0.35;
          const fp0 = evalCubicBezier(tp0, tp1, tp1, tp3, ftT);
          const ftAng = twAng + (ft === 0 ? 0.72 : -0.68) + (rand() - 0.5) * 0.35;
          const ftLen = 0.24 + rand() * 0.22;
          const fp3 = [
            fp0[0] + Math.cos(ftAng) * ftLen,
            fp0[1] + 0.08 + rand() * 0.22,
            fp0[2] + Math.sin(ftAng) * ftLen,
          ];
          const fp1 = [(fp0[0] + fp3[0]) * 0.5, fp0[1] + 0.10, (fp0[2] + fp3[2]) * 0.5];
          appendCurvedBranch(pos, norm, col, idx, fp0, fp1, fp1, fp3, 0.011, 0.004, 3, 4, false);
        }
      }
    }
  }

  // Add a few extra lush canopy dome anchors to give the sakura tree a classic full painterly silhouette
  const extraCrownAnchors = [
    [ 0.0,  3.95,  0.0,  0.88],
    [ 0.85, 3.65,  0.25, 0.82],
    [-0.95, 3.72,  0.15, 0.85],
    [ 1.65, 3.05, -0.15, 0.78],
    [-1.78, 3.18, -0.10, 0.80],
    [ 2.55, 2.55,  0.15, 0.74],
    [-2.62, 2.75, -0.15, 0.74],
    [ 0.25, 3.20, -1.15, 0.76],
    [-0.45, 3.35,  0.95, 0.78],
    [ 1.35, 2.35, -0.95, 0.68],
    [-1.42, 2.50, -0.88, 0.68],
  ];
  for (const [x, y, z, r] of extraCrownAnchors) {
    blossomAnchors.push({ pos: [x, y, z], radius: r });
  }

  // 3. Populate every branch anchor with 100% pure layered 5-petal sakura blossom sprigs (~5,800 sprigs!)
  // Inner core sprigs are deeper rose-pink for lush natural canopy volume; outer sprigs glow pastel-to-white pink
  const palette = [
    [0.92, 0.34, 0.60], // deep rose-pink inner shade
    [1.00, 0.54, 0.75], // vibrant sakura pink
    [1.00, 0.74, 0.86], // pastel soft pink
    [1.00, 0.90, 0.95], // luminous white-pink
  ];

  const sprigPosSize = [];
  const sprigColorRot = [];

  for (let i = 0; i < blossomAnchors.length; i++) {
    const a = blossomAnchors[i];
    const sprigCount = 82 + (i % 18);
    for (let s = 0; s < sprigCount; s++) {
      const theta = rand() * Math.PI * 2;
      const u = rand() * 2 - 1;
      // Fill both the dense core (r=0.05..0.5) and lacy outer crown (r=0.5..1.1) with pure sakura sprigs
      const radialFrac = Math.pow(rand(), 0.58);
      const shellR = (0.06 + radialFrac * 1.04) * a.radius;
      const radXY = Math.sqrt(Math.max(0, 1 - u * u));

      const sx = a.pos[0] + radXY * Math.cos(theta) * shellR * 1.12;
      const sy = a.pos[1] + u * shellR * 0.74;
      const sz = a.pos[2] + radXY * Math.sin(theta) * shellR * 1.08;

      const sprigSize = (0.17 + rand() * 0.19) * (radialFrac < 0.45 ? 1.15 : 1.0);
      const heightRatio = Math.max(0, Math.min(1, (sy - 1.5) / 2.8));
      const depthShade = 0.35 * radialFrac + 0.45 * heightRatio + 0.35 * rand();
      const colorIdx = Math.min(palette.length - 1, Math.floor(depthShade * palette.length));
      const sc = palette[colorIdx];

      sprigPosSize.push(sx, sy, sz, sprigSize);
      sprigColorRot.push(sc[0], sc[1], sc[2], rand());
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    colors: new Float32Array(col),
    indices: new Uint32Array(idx),
    blossomSprigs: {
      corners: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
      instPosSize: new Float32Array(sprigPosSize),
      instColorRot: new Float32Array(sprigColorRot),
      count: sprigPosSize.length / 4,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Instanced 3D Swaying Grass Blades (45,000 blades across the meadow)
// ---------------------------------------------------------------------------
export function createGrassBladeGeometryData() {
  // 3-segment tapered grass blade ribbon (7 vertices, 5 triangles)
  const w0 = 0.028;
  const w1 = 0.022;
  const w2 = 0.012;
  const positions = new Float32Array([
    -w0, 0.00, 0.0,
     w0, 0.00, 0.0,
    -w1, 0.36, 0.0,
     w1, 0.36, 0.0,
    -w2, 0.72, 0.0,
     w2, 0.72, 0.0,
     0.0, 1.00, 0.0,
  ]);
  const indices = new Uint16Array([
    0, 1, 2,  1, 3, 2,
    2, 3, 4,  3, 5, 4,
    4, 5, 6,
  ]);
  return { positions, indices };
}

export function createGrassInstancesData(count = 60000) {
  const rand = createRNG(88421);
  // Full 360° radial distribution centered on the cherry blossom tree at (0, 0)
  // Dense around the tree knoll and orbiting ring so every angle & zoom level looks lush
  const instPos = new Float32Array(count * 4);
  const instMeta = new Float32Array(count * 4);

  let p = 0;
  let m = 0;
  for (let i = 0; i < count; i++) {
    const theta = rand() * Math.PI * 2;
    // Denser near/mid meadow (r in [0.45, 20.5]) so close-up zoom & 360° orbit stay velvety
    const distTrunk = 0.42 + Math.pow(rand(), 1.18) * 20.0;
    const wx = Math.cos(theta) * distTrunk;
    const wz = Math.sin(theta) * distTrunk;

    const heightBase = distTrunk < 0.72 ? 0.15 + rand() * 0.14 : 0.25 + rand() * 0.36;
    const bladeH = heightBase * (0.85 + 0.32 * Math.sin(wx * 0.45 + wz * 0.35));
    const yaw = rand() * Math.PI * 2;

    const lean = 0.14 + rand() * 0.34;
    const hueShift = rand();
    const phase = rand() * Math.PI * 2;

    const treeRing = Math.exp(-(distTrunk * distTrunk) / 28.0);
    const petalFlag = rand() < (0.015 + treeRing * 0.09) ? 1.0 : 0.0;

    instPos[p++] = wx;
    instPos[p++] = wz;
    instPos[p++] = bladeH;
    instPos[p++] = yaw;

    instMeta[m++] = lean;
    instMeta[m++] = hueShift;
    instMeta[m++] = phase;
    instMeta[m++] = petalFlag;
  }

  return { instPos, instMeta, count };
}

// ---------------------------------------------------------------------------
// 4. Shared Scene Geometries & Sakura Halo Texture
// ---------------------------------------------------------------------------
export function createFullscreenTriangleData() {
  return {
    positions: new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
    uvs: new Float32Array([0, 0, 2, 0, 0, 2]),
    indices: new Uint16Array([0, 1, 2]),
  };
}

export function createCubeData() {
  const s = 1.0;
  const positions = new Float32Array([
    -s, -s,  s,   s, -s,  s,   s,  s,  s,  -s,  s,  s,
    -s, -s, -s,  -s,  s, -s,   s,  s, -s,   s, -s, -s,
    -s,  s, -s,  -s,  s,  s,   s,  s,  s,   s,  s, -s,
    -s, -s, -s,   s, -s, -s,   s, -s,  s,  -s, -s,  s,
     s, -s, -s,   s,  s, -s,   s,  s,  s,   s, -s,  s,
    -s, -s, -s,  -s, -s,  s,  -s,  s,  s,  -s,  s, -s,
  ]);
  const indices = new Uint16Array([
     0,  1,  2,   0,  2,  3,
     4,  5,  6,   4,  6,  7,
     8,  9, 10,   8, 10, 11,
    12, 13, 14,  12, 14, 15,
    16, 17, 18,  16, 18, 19,
    20, 21, 22,  20, 22, 23,
  ]);
  return { positions, indices };
}

export function createTerrainGridData(segments = 256) {
  const vertsPerRow = segments + 1;
  const positions = new Float32Array(vertsPerRow * vertsPerRow * 3);
  const uvs = new Float32Array(vertsPerRow * vertsPerRow * 2);

  for (let z = 0; z <= segments; z++) {
    const v = z / segments;
    const pz = v * 2 - 1;
    for (let x = 0; x <= segments; x++) {
      const u = x / segments;
      const px = u * 2 - 1;
      const i = z * vertsPerRow + x;
      positions[i * 3 + 0] = px;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = pz;
      uvs[i * 2 + 0] = u;
      uvs[i * 2 + 1] = v;
    }
  }

  const indices = new Uint32Array(segments * segments * 6);
  let ptr = 0;
  for (let z = 0; z < segments; z++) {
    for (let x = 0; x < segments; x++) {
      const a = z * vertsPerRow + x;
      const b = a + 1;
      const c = a + vertsPerRow;
      const d = c + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  return { positions, uvs, indices };
}

export function createGlowQuadData() {
  return {
    positions: new Float32Array([
      -0.5, -0.5, 0,
       0.5, -0.5, 0,
       0.5,  0.5, 0,
      -0.5,  0.5, 0,
    ]),
    uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
  };
}

// Soft sakura-pink canopy dome halo for radial volumetric rays
export function generateGlowTextureData(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      // Wide soft cherry-tree crown dome shape
      const dx = nx * 0.82;
      const dy = (ny + 0.05) * 1.15;
      const d = Math.hypot(dx, dy);
      const glow = Math.exp(-d * d * 5.2);
      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.min(255, Math.round(glow * 255));
      data[idx + 1] = Math.min(255, Math.round(glow * 155));
      data[idx + 2] = Math.min(255, Math.round(glow * 205));
      data[idx + 3] = 255;
    }
  }
  return { size, data };
}

export function createParticleRenderData(gridSize = 32, subSteps = 9) {
  const count = gridSize * gridSize * subSteps;
  const data = new Float32Array(count * 4);
  let ptr = 0;
  for (let y = 0; y < gridSize; y++) {
    const v = (y + 0.5) / gridSize;
    for (let x = 0; x < gridSize; x++) {
      const u = (x + 0.5) / gridSize;
      for (let s = 0; s < subSteps; s++) {
        data[ptr++] = u;
        data[ptr++] = v;
        data[ptr++] = (s / (subSteps - 1)) * 2.0;
        data[ptr++] = 0;
      }
    }
  }
  return { data, count };
}

export function createParticleLightMapData(gridSize = 32) {
  const count = gridSize * gridSize;
  const data = new Float32Array(count * 2);
  let ptr = 0;
  for (let y = 0; y < gridSize; y++) {
    const v = (y + 0.5) / gridSize;
    for (let x = 0; x < gridSize; x++) {
      const u = (x + 0.5) / gridSize;
      data[ptr++] = u;
      data[ptr++] = v;
    }
  }
  return { data, count };
}
