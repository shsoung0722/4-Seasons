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

// Shared conical fir profile so Winter pine needles, ornaments, and fairy lights align seamlessly
export function christmasConeRadius(y, theta = 0) {
  const hFrac = Math.max(0, Math.min(1, (y - 0.68) / 4.0));
  const baseR = (1.0 - hFrac) * 2.15 + 0.08;
  const tierRipple = 1.0 + 0.11 * Math.sin(hFrac * 7.0 * Math.PI * 2);
  const boughLobe = 1.0 + 0.06 * Math.cos(theta * 6.0 + Math.floor(hFrac * 7.0) * 1.1);
  return baseR * tierRipple * boughLobe;
}

export function createCherryBlossomTreeData() {
  // Build identical-topology tree geometry for each of the 4 iconic seasonal silhouettes:
  // 0 = Spring (wide-spreading Sakura umbrella)
  // 1 = Summer (tall grand lush Zelkova dome)
  // 2 = Autumn (gracefully tiered horizontal Japanese Maple)
  // 3 = Winter (tall pointed conical Christmas Fir)
  const buildSeasonSkeleton = (seasonIdx) => {
    const rand = createRNG(20260412);
    const pos = [];
    const norm = [];
    const col = [];
    const idx = [];

    // 1. Primary sculpted trunk per season
    let trunkP0, trunkP1, trunkP2, trunkP3, trunkR0, trunkR1;
    if (seasonIdx === 0) {
      // Spring: graceful curved sakura trunk
      trunkP0 = [0.0, -0.18, 0.0];
      trunkP1 = [0.06, 0.55, 0.04];
      trunkP2 = [-0.14, 1.18, -0.05];
      trunkP3 = [-0.06, 1.68, 0.02];
      trunkR0 = 0.31; trunkR1 = 0.20;
    } else if (seasonIdx === 1) {
      // Summer: tall proud sturdy Zelkova trunk
      trunkP0 = [0.0, -0.18, 0.0];
      trunkP1 = [0.02, 0.62, 0.02];
      trunkP2 = [-0.04, 1.38, -0.02];
      trunkP3 = [-0.02, 2.08, 0.01];
      trunkR0 = 0.35; trunkR1 = 0.23;
    } else if (seasonIdx === 2) {
      // Autumn: sinuous sculptural Japanese maple trunk
      trunkP0 = [0.0, -0.18, 0.0];
      trunkP1 = [-0.12, 0.48, 0.06];
      trunkP2 = [0.14, 1.06, -0.08];
      trunkP3 = [0.05, 1.62, 0.02];
      trunkR0 = 0.27; trunkR1 = 0.16;
    } else {
      // Winter: tall straight central Christmas fir spire trunk
      trunkP0 = [0.0, -0.18, 0.0];
      trunkP1 = [0.0, 1.25, 0.0];
      trunkP2 = [0.0, 3.05, 0.0];
      trunkP3 = [0.0, 4.65, 0.0];
      trunkR0 = 0.27; trunkR1 = 0.032;
    }

    appendCurvedBranch(pos, norm, col, idx, trunkP0, trunkP1, trunkP2, trunkP3, trunkR0, trunkR1, 14, 12, true);

    // Gnarled exposed surface roots (subtly tucked in Winter under snow skirt, grander in Summer)
    const rootReachScale = seasonIdx === 1 ? 1.15 : seasonIdx === 3 ? 0.72 : 1.0;
    for (let r = 0; r < 7; r++) {
      const ang = (r / 7) * Math.PI * 2 + 0.25 + (rand() - 0.5) * 0.22;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const swayA = ang + (r % 2 === 0 ? 0.28 : -0.24);
      const c2 = Math.cos(swayA), s2 = Math.sin(swayA);
      const reach = (0.78 + rand() * 0.34) * rootReachScale;
      appendCurvedBranch(
        pos, norm, col, idx,
        [ca * 0.14, 0.26, sa * 0.14],
        [ca * 0.36 * rootReachScale, 0.08, sa * 0.36 * rootReachScale],
        [c2 * (reach * 0.72), -0.05, s2 * (reach * 0.72)],
        [c2 * reach, -0.24, s2 * reach],
        0.13 * rootReachScale, 0.026, 7, 7, false
      );
    }

    const blossomAnchors = [];

    // 2. Seven primary boughs defined per season (exact same subCount array [4,4,4,3,3,2,3] for identical topology!)
    const seasonalBoughs = [
      // Season 0: Spring Sakura (wide graceful umbrella)
      [
        { startT: 0.86, p1: [ 0.55, 2.05,  0.15], p2: [ 1.55, 2.55,  0.28], p3: [ 2.45, 2.38,  0.35], r0: 0.15,  r1: 0.048, subCount: 4 },
        { startT: 0.90, p1: [-0.65, 2.20, -0.12], p2: [-1.62, 2.85, -0.22], p3: [-2.52, 2.68, -0.25], r0: 0.145, r1: 0.045, subCount: 4 },
        { startT: 0.98, p1: [ 0.15, 2.35, -0.20], p2: [ 0.48, 3.25, -0.45], p3: [ 0.75, 3.85, -0.35], r0: 0.135, r1: 0.042, subCount: 4 },
        { startT: 0.88, p1: [-0.15, 2.10, -0.58], p2: [-0.45, 2.68, -1.25], p3: [-0.88, 2.82, -1.78], r0: 0.12,  r1: 0.038, subCount: 3 },
        { startT: 0.94, p1: [-0.28, 2.30,  0.45], p2: [-0.72, 3.15,  1.05], p3: [-1.05, 3.68,  1.48], r0: 0.125, r1: 0.040, subCount: 3 },
        { startT: 0.72, p1: [ 0.42, 1.72, -0.32], p2: [ 1.18, 2.02, -0.82], p3: [ 1.82, 1.92, -1.12], r0: 0.095, r1: 0.030, subCount: 2 },
        { startT: 0.84, p1: [ 0.46, 2.05,  0.52], p2: [ 1.12, 2.75,  1.18], p3: [ 1.72, 2.65,  1.62], r0: 0.115, r1: 0.036, subCount: 3 },
      ],
      // Season 1: Summer Zelkova (tall majestic upward-fanning vase crown & grand dome)
      [
        { startT: 0.88, p1: [ 0.52, 2.65,  0.14], p2: [ 1.38, 3.55,  0.24], p3: [ 2.18, 3.92,  0.32], r0: 0.165, r1: 0.052, subCount: 4 },
        { startT: 0.90, p1: [-0.56, 2.72, -0.10], p2: [-1.45, 3.68, -0.20], p3: [-2.24, 4.05, -0.24], r0: 0.16,  r1: 0.050, subCount: 4 },
        { startT: 0.98, p1: [ 0.10, 2.95, -0.12], p2: [ 0.24, 3.95, -0.24], p3: [ 0.36, 4.72, -0.22], r0: 0.155, r1: 0.048, subCount: 4 },
        { startT: 0.90, p1: [-0.14, 2.65, -0.52], p2: [-0.42, 3.45, -1.22], p3: [-0.78, 3.82, -1.85], r0: 0.135, r1: 0.042, subCount: 3 },
        { startT: 0.95, p1: [-0.22, 2.85,  0.46], p2: [-0.58, 3.78,  1.08], p3: [-0.90, 4.35,  1.58], r0: 0.14,  r1: 0.044, subCount: 3 },
        { startT: 0.80, p1: [ 0.42, 2.42, -0.34], p2: [ 1.08, 3.12, -0.92], p3: [ 1.65, 3.42, -1.35], r0: 0.115, r1: 0.036, subCount: 2 },
        { startT: 0.86, p1: [ 0.44, 2.65,  0.48], p2: [ 1.05, 3.55,  1.15], p3: [ 1.62, 3.95,  1.65], r0: 0.13,  r1: 0.040, subCount: 3 },
      ],
      // Season 2: Autumn Japanese Maple (sculptural staggered horizontal layered pads)
      [
        { startT: 0.68, p1: [ 0.65, 1.58,  0.12], p2: [ 1.68, 1.78,  0.22], p3: [ 2.68, 1.72,  0.28], r0: 0.135, r1: 0.038, subCount: 4 },
        { startT: 0.84, p1: [-0.62, 2.02, -0.10], p2: [-1.62, 2.45, -0.18], p3: [-2.62, 2.40, -0.22], r0: 0.13,  r1: 0.036, subCount: 4 },
        { startT: 0.98, p1: [ 0.18, 2.38, -0.14], p2: [ 0.62, 3.15, -0.28], p3: [ 1.18, 3.52, -0.24], r0: 0.125, r1: 0.034, subCount: 4 },
        { startT: 0.78, p1: [-0.20, 1.85, -0.58], p2: [-0.52, 2.15, -1.38], p3: [-0.95, 2.12, -2.02], r0: 0.11,  r1: 0.032, subCount: 3 },
        { startT: 0.94, p1: [-0.32, 2.32,  0.42], p2: [-0.92, 2.98,  0.92], p3: [-1.45, 3.22,  1.35], r0: 0.115, r1: 0.034, subCount: 3 },
        { startT: 0.56, p1: [ 0.36, 1.28, -0.32], p2: [ 1.05, 1.42, -0.88], p3: [ 1.72, 1.38, -1.24], r0: 0.09,  r1: 0.026, subCount: 2 },
        { startT: 0.88, p1: [ 0.48, 2.18,  0.52], p2: [ 1.24, 2.68,  1.14], p3: [ 1.92, 2.62,  1.52], r0: 0.105, r1: 0.030, subCount: 3 },
      ],
      // Season 3: Winter Conical Christmas Fir (7 spiraled descending evergreen bough tiers tucked cleanly inside pine skirt)
      [
        { startT: 0.24, p1: [ 0.52, 1.02,  0.14], p2: [ 1.12, 0.84,  0.26], p3: [ 1.62, 0.78,  0.34], r0: 0.105, r1: 0.024, subCount: 4 },
        { startT: 0.28, p1: [-0.50, 1.18, -0.18], p2: [-1.06, 1.00, -0.32], p3: [-1.52, 0.94, -0.40], r0: 0.102, r1: 0.024, subCount: 4 },
        { startT: 0.76, p1: [ 0.15, 3.55, -0.11], p2: [ 0.34, 3.45, -0.22], p3: [ 0.50, 3.42, -0.28], r0: 0.068, r1: 0.016, subCount: 4 },
        { startT: 0.38, p1: [-0.15, 1.68, -0.46], p2: [-0.34, 1.50, -0.94], p3: [-0.52, 1.44, -1.30], r0: 0.092, r1: 0.022, subCount: 3 },
        { startT: 0.56, p1: [-0.21, 2.55,  0.34], p2: [-0.45, 2.40,  0.68], p3: [-0.66, 2.35,  0.92], r0: 0.082, r1: 0.020, subCount: 3 },
        { startT: 0.46, p1: [ 0.34, 2.08, -0.28], p2: [ 0.74, 1.92, -0.62], p3: [ 1.06, 1.86, -0.84], r0: 0.085, r1: 0.020, subCount: 2 },
        { startT: 0.64, p1: [ 0.27, 2.95,  0.30], p2: [ 0.54, 2.83,  0.58], p3: [ 0.76, 2.78,  0.76], r0: 0.075, r1: 0.018, subCount: 3 },
      ],
    ];

    const mainBoughs = seasonalBoughs[seasonIdx];

    for (const b of mainBoughs) {
      const p0 = evalCubicBezier(trunkP0, trunkP1, trunkP2, trunkP3, b.startT);
      appendCurvedBranch(pos, norm, col, idx, p0, b.p1, b.p2, b.p3, b.r0, b.r1, 10, 9, false);

      blossomAnchors.push({ pos: b.p3, radius: seasonIdx === 1 ? 0.92 : seasonIdx === 2 ? 0.76 : 0.78 });

      for (let s = 0; s < b.subCount; s++) {
        const st = 0.42 + (s / b.subCount) * 0.52;
        const sp0 = evalCubicBezier(p0, b.p1, b.p2, b.p3, st);
        const side = (s % 2 === 0 ? 1 : -1);
        const spreadAng = Math.atan2(b.p3[2], b.p3[0]) + side * (0.55 + rand() * 0.45);
        const rLen = rand();
        const rLift = rand();

        let len, lift;
        if (seasonIdx === 1) {
          // Summer Zelkova: fuller upward-arching secondary limbs
          len = (0.78 + rLen * 0.66);
          lift = (0.48 + rLift * 0.62);
        } else if (seasonIdx === 2) {
          // Autumn Maple: wide flat horizontal fan shelves
          len = (0.78 + rLen * 0.62);
          lift = (0.06 + rLift * 0.24);
        } else if (seasonIdx === 3) {
          // Winter Fir: compact downward-sloping lateral pine boughs staying neatly inside cone
          const coneScale = Math.max(0.28, 1.0 - (sp0[1] - 0.65) / 4.2);
          len = (0.42 + rLen * 0.36) * coneScale;
          lift = (-0.12 + rLift * 0.14);
        } else {
          // Spring Sakura
          len = (0.75 + rLen * 0.65);
          lift = (0.32 + rLift * 0.55);
        }

        const dx = Math.cos(spreadAng) * len;
        const dz = Math.sin(spreadAng) * len;
        const sp1 = [sp0[0] + dx * 0.35, sp0[1] + lift * 0.55, sp0[2] + dz * 0.35];
        const sp2 = [sp0[0] + dx * 0.75, sp0[1] + lift * 0.95, sp0[2] + dz * 0.75];
        const sp3 = [sp0[0] + dx, sp0[1] + lift * 0.85, sp0[2] + dz];
        appendCurvedBranch(pos, norm, col, idx, sp0, sp1, sp2, sp3, b.r0 * 0.48, 0.018, 6, 6, false);

        const rA1 = rand();
        const rA2 = rand();
        blossomAnchors.push({ pos: sp2, radius: (seasonIdx === 1 ? 0.74 : 0.65) + rA1 * 0.22 });
        blossomAnchors.push({ pos: sp3, radius: (seasonIdx === 1 ? 0.80 : 0.72) + rA2 * 0.25 });

        for (let tw = 0; tw < 2; tw++) {
          const twT = 0.50 + tw * 0.38;
          const tp0 = evalCubicBezier(sp0, sp1, sp2, sp3, twT);
          const twAng = spreadAng + (tw === 0 ? 0.65 : -0.65) + (rand() - 0.5) * 0.3;
          const rTwLen = rand();
          const rTwLift = rand();
          const twScale = seasonIdx === 3 ? Math.max(0.25, 0.65 * (1.0 - (tp0[1] - 0.65) / 4.2)) : 1.0;
          const twLen = (0.45 + rTwLen * 0.36) * twScale;
          const twLift = seasonIdx === 2
            ? 0.04 + rTwLift * 0.14
            : seasonIdx === 3
              ? -0.04 + rTwLift * 0.10
              : (seasonIdx === 1 ? 0.26 : 0.16) + rTwLift * 0.36;
          const tp3 = [
            tp0[0] + Math.cos(twAng) * twLen,
            tp0[1] + twLift,
            tp0[2] + Math.sin(twAng) * twLen,
          ];
          const tp1 = [(tp0[0] + tp3[0]) * 0.5, tp0[1] + twLift * 0.65, (tp0[2] + tp3[2]) * 0.5];
          appendCurvedBranch(pos, norm, col, idx, tp0, tp1, tp1, tp3, 0.026, 0.010, 4, 5, false);
          blossomAnchors.push({ pos: tp3, radius: (seasonIdx === 1 ? 0.64 : 0.55) + rand() * 0.25 });

          for (let ft = 0; ft < 2; ft++) {
            const ftT = 0.55 + ft * 0.35;
            const fp0 = evalCubicBezier(tp0, tp1, tp1, tp3, ftT);
            const ftAng = twAng + (ft === 0 ? 0.72 : -0.68) + (rand() - 0.5) * 0.35;
            const rFtLen = rand();
            const rFtLift = rand();
            const ftLen = (0.24 + rFtLen * 0.22) * twScale;
            const ftLift = seasonIdx === 2
              ? 0.02 + rFtLift * 0.08
              : seasonIdx === 3
                ? -0.02 + rFtLift * 0.06
                : 0.08 + rFtLift * 0.22;
            const fp3 = [
              fp0[0] + Math.cos(ftAng) * ftLen,
              fp0[1] + ftLift,
              fp0[2] + Math.sin(ftAng) * ftLen,
            ];
            const fp1 = [(fp0[0] + fp3[0]) * 0.5, fp0[1] + ftLift * 0.5, (fp0[2] + fp3[2]) * 0.5];
            appendCurvedBranch(pos, norm, col, idx, fp0, fp1, fp1, fp3, 0.011, 0.004, 3, 4, false);
          }
        }
      }
    }

    // Extra crown dome anchors (same count = 11 per season so foliage sprig count matches 1-to-1!)
    const extraAnchorsBySeason = [
      // Spring Sakura umbrella
      [
        [ 0.0,  3.95,  0.0,  0.88], [ 0.85, 3.65,  0.25, 0.82], [-0.95, 3.72,  0.15, 0.85],
        [ 1.65, 3.05, -0.15, 0.78], [-1.78, 3.18, -0.10, 0.80], [ 2.55, 2.55,  0.15, 0.74],
        [-2.62, 2.75, -0.15, 0.74], [ 0.25, 3.20, -1.15, 0.76], [-0.45, 3.35,  0.95, 0.78],
        [ 1.35, 2.35, -0.95, 0.68], [-1.42, 2.50, -0.88, 0.68],
      ],
      // Summer Zelkova tall grand lush dome
      [
        [ 0.0,  4.85,  0.0,  1.05], [ 0.95, 4.55,  0.28, 0.96], [-1.05, 4.60,  0.18, 0.98],
        [ 1.82, 4.05, -0.14, 0.92], [-1.92, 4.12, -0.12, 0.92], [ 2.48, 3.45,  0.18, 0.86],
        [-2.52, 3.55, -0.18, 0.86], [ 0.22, 4.18, -1.35, 0.90], [-0.38, 4.28,  1.25, 0.92],
        [ 1.48, 3.32, -1.18, 0.82], [-1.52, 3.42, -1.12, 0.82],
      ],
      // Autumn Japanese Maple sculptural multi-tier pads
      [
        [ 0.20, 3.72, -0.10, 0.82], [ 1.15, 3.42,  0.18, 0.78], [-1.18, 3.30,  0.35, 0.80],
        [ 2.15, 2.42,  0.22, 0.76], [-2.25, 2.52, -0.18, 0.78], [ 2.82, 1.78,  0.28, 0.74],
        [-2.72, 2.38, -0.25, 0.74], [ 0.28, 2.72, -1.35, 0.76], [-0.62, 3.05,  1.15, 0.78],
        [ 1.78, 1.45, -1.18, 0.68], [-1.32, 2.08, -1.55, 0.72],
      ],
      // Winter placeholder (Winter sprigs are placed directly along the crisp conical fir surface below!)
      [
        [0, 4.5, 0, 0.3], [0, 4.0, 0, 0.45], [0, 3.5, 0, 0.6], [0, 3.0, 0, 0.75],
        [0, 2.5, 0, 0.9], [0, 2.1, 0, 1.0],  [0, 1.7, 0, 1.1], [0, 1.4, 0, 1.2],
        [0, 1.1, 0, 1.3], [0, 0.9, 0, 1.35], [0, 0.75, 0, 1.4],
      ],
    ];
    for (const [x, y, z, r] of extraAnchorsBySeason[seasonIdx]) {
      blossomAnchors.push({ pos: [x, y, z], radius: r });
    }

    return { pos, norm, col, idx, blossomAnchors };
  };

  const skel0 = buildSeasonSkeleton(0);
  const skel1 = buildSeasonSkeleton(1);
  const skel2 = buildSeasonSkeleton(2);
  const skel3 = buildSeasonSkeleton(3);

  // 3. Generate synchronized 4-season foliage sprig target positions (~5,800 sprigs)
  const rand = createRNG(20260499);
  const palette = [
    [0.92, 0.34, 0.60],
    [1.00, 0.54, 0.75],
    [1.00, 0.74, 0.86],
    [1.00, 0.90, 0.95],
  ];

  const sprigPos0 = [];
  const sprigPos1 = [];
  const sprigPos2 = [];
  const sprigPos3 = [];
  const sprigColorRot = [];

  const anchorCount = skel0.blossomAnchors.length;
  for (let i = 0; i < anchorCount; i++) {
    const a0 = skel0.blossomAnchors[i];
    const a1 = skel1.blossomAnchors[i];
    const a2 = skel2.blossomAnchors[i];
    const sprigCount = 118 + (i % 22);

    for (let s = 0; s < sprigCount; s++) {
      const theta = rand() * Math.PI * 2;
      const u = rand() * 2 - 1;
      const radialFrac = Math.pow(rand(), 0.58);
      const radXY = Math.sqrt(Math.max(0, 1 - u * u));
      const sizeRand = rand();
      const shadeRand = rand();
      const rotSeed = rand();

      // Season 0: Spring Sakura cloud
      const shell0 = (0.06 + radialFrac * 1.04) * a0.radius;
      const sx0 = a0.pos[0] + radXY * Math.cos(theta) * shell0 * 1.12;
      const sy0 = a0.pos[1] + u * shell0 * 0.74;
      const sz0 = a0.pos[2] + radXY * Math.sin(theta) * shell0 * 1.08;
      const szSize0 = (0.145 + sizeRand * 0.15) * (radialFrac < 0.42 ? 1.12 : 0.96);

      // Season 1: Summer Zelkova grand lush dome
      const shell1 = (0.08 + radialFrac * 1.08) * a1.radius;
      const sx1 = a1.pos[0] + radXY * Math.cos(theta) * shell1 * 1.14;
      const sy1 = a1.pos[1] + u * shell1 * 0.86;
      const sz1 = a1.pos[2] + radXY * Math.sin(theta) * shell1 * 1.12;
      const szSize1 = (0.140 + sizeRand * 0.145) * (radialFrac < 0.42 ? 1.10 : 0.96);

      // Season 2: Autumn Maple crisp flattened layered horizontal pads
      const shell2 = (0.08 + radialFrac * 1.05) * a2.radius;
      const sx2 = a2.pos[0] + radXY * Math.cos(theta) * shell2 * 1.24;
      const sy2 = a2.pos[1] + u * shell2 * 0.42;
      const sz2 = a2.pos[2] + radXY * Math.sin(theta) * shell2 * 1.20;
      const szSize2 = (0.138 + sizeRand * 0.142) * (radialFrac < 0.42 ? 1.08 : 0.96);

      // Season 3: Winter Conical Christmas Fir!
      // Match azimuth to Autumn/Spring sprig direction so leaves sweep smoothly into the cone without chaotic crossing!
      const srcAngle = Math.atan2(sz2, sx2) + (rotSeed - 0.5) * 0.45;
      // Distribute heights cleanly across the cone weighted toward wider lower tiers (sqrt distribution = uniform surface density!)
      const hRaw = 1.0 - Math.sqrt(Math.max(0.0004, (i * 0.6180339 + s * 0.381966 + rotSeed) % 1.0));
      // Blend slightly with source height so upper canopy sprigs glide toward the spire while lower ones form the skirt
      const srcHFrac = Math.max(0, Math.min(1, (sy2 - 1.2) / 2.8));
      const coneHFrac = Math.max(0.0, Math.min(0.995, hRaw * 0.72 + srcHFrac * 0.28));
      const sy3 = 0.68 + coneHFrac * 4.00;
      const maxConeR = christmasConeRadius(sy3, srcAngle);
      // Fill dense outer pine shell + inner evergreen volume so cone reads solid & lush from 360°
      const coneRadial = (0.34 + 0.66 * Math.pow(radialFrac, 0.62)) * maxConeR;
      const sx3 = Math.cos(srcAngle) * coneRadial;
      const sz3 = Math.sin(srcAngle) * coneRadial;
      // Slightly fuller pine bough cards near lower tiers, fine crisp tip needles near the spire
      const szSize3 = (0.125 + sizeRand * 0.115) * (0.58 + 0.58 * (1.0 - coneHFrac));

      const heightRatio = Math.max(0, Math.min(1, (sy0 - 1.5) / 2.8));
      const depthShade = 0.35 * radialFrac + 0.45 * heightRatio + 0.35 * shadeRand;
      const colorIdx = Math.min(palette.length - 1, Math.floor(depthShade * palette.length));
      const sc = palette[colorIdx];

      sprigPos0.push(sx0, sy0, sz0, szSize0);
      sprigPos1.push(sx1, sy1, sz1, szSize1);
      sprigPos2.push(sx2, sy2, sz2, szSize2);
      sprigPos3.push(sx3, sy3, sz3, szSize3);
      sprigColorRot.push(sc[0], sc[1], sc[2], rotSeed);
    }
  }

  return {
    positions0: new Float32Array(skel0.pos),
    positions1: new Float32Array(skel1.pos),
    positions2: new Float32Array(skel2.pos),
    positions3: new Float32Array(skel3.pos),
    normals0: new Float32Array(skel0.norm),
    normals1: new Float32Array(skel1.norm),
    normals2: new Float32Array(skel2.norm),
    normals3: new Float32Array(skel3.norm),
    colors: new Float32Array(skel0.col),
    indices: new Uint32Array(skel0.idx),
    blossomSprigs: {
      corners: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
      instPosSize0: new Float32Array(sprigPos0),
      instPosSize1: new Float32Array(sprigPos1),
      instPosSize2: new Float32Array(sprigPos2),
      instPosSize3: new Float32Array(sprigPos3),
      instColorRot: new Float32Array(sprigColorRot),
      count: sprigPos0.length / 4,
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

// ---------------------------------------------------------------------------
// 5. Seasonal Ground Details: Spring/Autumn 3D Flowers, Piled Autumn Leaves,
//    and Sculpted 3D Winter Snowman
// ---------------------------------------------------------------------------
// Positioned cleanly on screen-right foreground/midground beside the conical Christmas tree skirt
export const SNOWMAN_POS = [-2.65, -1.68];
export const SNOWMAN_YAW = Math.PI - 0.30;

// Lightweight 3D flower geometry (16 triangles total):
// - Gently curved tapered stem + 2 angled basal leaves (partType = 0)
// - Cupped 8-segment 3D blossom corolla at stem tip (partType = 1) that unfolds smoothly from a bud
export function createFlowerGeometryData() {
  const pos = [];
  const uvType = []; // (u, v, partType: 0=stem/leaf, 1=blossom corolla)
  const idx = [];

  // 1. 2-segment slightly arching stem (y: 0 -> 1)
  const sw0 = 0.015, sw1 = 0.011, sw2 = 0.008;
  const stemVerts = [
    [-sw0, 0.00, 0.00,  0.0, 0.0, 0.0],
    [ sw0, 0.00, 0.00,  1.0, 0.0, 0.0],
    [-sw1, 0.52, 0.03,  0.0, 0.5, 0.0],
    [ sw1, 0.52, 0.03,  1.0, 0.5, 0.0],
    [-sw2, 1.00, 0.07,  0.0, 1.0, 0.0],
    [ sw2, 1.00, 0.07,  1.0, 1.0, 0.0],
  ];
  for (const v of stemVerts) {
    pos.push(v[0], v[1], v[2]);
    uvType.push(v[3], v[4], v[5]);
  }
  idx.push(0, 1, 2,  1, 3, 2,  2, 3, 4,  3, 5, 4);

  // 2. Two graceful small basal leaves flanking the lower stem
  const addBasalLeaf = (side) => {
    const b = pos.length / 3;
    pos.push(
      side * 0.006, 0.14, 0.005,
      side * 0.055, 0.28, 0.035,
      side * 0.018, 0.34, 0.025,
      side * 0.105, 0.40, 0.055
    );
    uvType.push(
      0.5, 0.15, 0.0,
      1.0, 0.45, 0.0,
      0.0, 0.55, 0.0,
      0.5, 0.90, 0.0
    );
    idx.push(b, b + 1, b + 2,  b + 1, b + 3, b + 2);
  };
  addBasalLeaf(1);
  addBasalLeaf(-1);

  // 3. Cupped 8-segment 3D blossom corolla centered at local origin; vertex shader
  //    places it at stem tip (0, 1.0, 0.07) and smoothly unfolds its cup from bud -> full bloom
  const centerIdx = pos.length / 3;
  pos.push(0.0, 0.0, 0.0);
  uvType.push(0.0, 0.0, 1.0);

  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    pos.push(ca, 0.0, sa);
    uvType.push(ca, sa, 1.0);
  }
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    idx.push(centerIdx, centerIdx + 1 + i, centerIdx + 1 + next);
  }

  return {
    positions: new Float32Array(pos),
    uvType: new Float32Array(uvType),
    indices: new Uint16Array(idx),
  };
}

// Organic clustered meadow flower placement (Spring wildflowers or Autumn cosmos/mums)
export function createFlowerInstancesData(count = 1400, season = 'spring') {
  const isSpring = season === 'spring';
  const rand = createRNG(isSpring ? 314159 : 271828);

  // Generate organic botanical patch centers encircling the meadow so flowers grow in natural drifts
  const patchCount = isSpring ? 26 : 20;
  const patches = [];
  for (let i = 0; i < patchCount; i++) {
    const baseAng = (i / patchCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const dist = (isSpring ? 1.55 : 2.1) + Math.pow(rand(), 0.85) * (isSpring ? 11.2 : 12.2);
    const px = Math.cos(baseAng) * dist;
    const pz = Math.sin(baseAng) * dist;
    patches.push({
      x: px,
      z: pz,
      spread: 0.75 + rand() * 1.65,
      colorBias: rand(),
      speciesBias: rand(),
      waveDelay: rand() * 0.45,
    });
  }

  const instPos = new Float32Array(count * 4);
  const instMeta = new Float32Array(count * 4);

  let p = 0;
  let m = 0;
  let placed = 0;
  let attempts = 0;

  while (placed < count && attempts < count * 5) {
    attempts++;
    let wx, wz, colorSeed, speciesSeed, waveBias;

    if (rand() < 0.78) {
      // Clustered in a meadow flower drift
      const patch = patches[Math.floor(rand() * patches.length)];
      const a = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 0.65) * patch.spread;
      wx = patch.x + Math.cos(a) * r;
      wz = patch.z + Math.sin(a) * r;
      colorSeed = (patch.colorBias + (rand() - 0.5) * 0.24 + 1.0) % 1.0;
      speciesSeed = rand() < 0.7 ? patch.speciesBias : rand();
      waveBias = patch.waveDelay;
    } else {
      // Free-scattered individual meadow blooms
      const a = rand() * Math.PI * 2;
      const r = 1.25 + Math.pow(rand(), 1.08) * 14.5;
      wx = Math.cos(a) * r;
      wz = Math.sin(a) * r;
      colorSeed = rand();
      speciesSeed = rand();
      waveBias = rand() * 0.55;
    }

    // Keep immediate tree trunk clear
    const dTrunk = Math.hypot(wx, wz);
    if (dTrunk < 0.92 || dTrunk > 17.5) continue;

    // Gentle radial + patch-coherent stagger so blooms spread naturally in waves across the meadow
    const radialWave = Math.min(1.0, dTrunk / 15.0) * 0.35;
    const stagger = Math.min(1.0, Math.max(0.0, waveBias * 0.65 + radialWave + rand() * 0.28));

    const stemH = isSpring
      ? 0.24 + rand() * 0.24
      : 0.34 + rand() * 0.36; // Autumn cosmos stand slightly taller & airier above the golden grass
    const headRadius = isSpring
      ? 0.068 + rand() * 0.052
      : 0.082 + rand() * 0.056;
    const yaw = rand() * Math.PI * 2;

    instPos[p++] = wx;
    instPos[p++] = wz;
    instPos[p++] = stemH;
    instPos[p++] = yaw;

    instMeta[m++] = headRadius;
    instMeta[m++] = colorSeed;
    instMeta[m++] = stagger;
    instMeta[m++] = speciesSeed;
    placed++;
  }

  return {
    instPos: instPos.subarray(0, placed * 4),
    instMeta: instMeta.subarray(0, placed * 4),
    count: placed,
  };
}

// Gently curled 3D fallen autumn leaf card (5 verts, 4 triangles for realistic bowed silhouette)
export function createFallenLeafGeometryData() {
  const positions = new Float32Array([
     0.0, 0.014,  0.0,   // center slightly arched
    -1.0, 0.042, -1.0,   // curled corner 0
     1.0, 0.020, -1.0,   // corner 1
     1.0, 0.046,  1.0,   // curled corner 2
    -1.0, 0.018,  1.0,   // corner 3
  ]);
  const uvs = new Float32Array([
     0.0,  0.0,
    -1.0, -1.0,
     1.0, -1.0,
     1.0,  1.0,
    -1.0,  1.0,
  ]);
  const indices = new Uint16Array([
    0, 1, 2,
    0, 2, 3,
    0, 3, 4,
    0, 4, 1,
  ]);
  return { positions, uvs, indices };
}

// Piled & wind-drifted autumn fallen leaves concentrated beneath the tree canopy and meadow hollows
export function createFallenLeafInstancesData(count = 3600) {
  const rand = createRNG(902107);

  // Organic leaf-pile mound centers around the tree roots, canopy drip-line, and scenic foreground
  const drifts = [
    // Hero foreground & tree-base cozy leaf drifts
    { x:  1.45, z: -1.85, radius: 1.55, height: 0.22 },
    { x: -1.55, z: -1.65, radius: 1.45, height: 0.20 },
    { x:  0.15, z: -2.65, radius: 1.65, height: 0.19 },
    { x: -0.75, z: -0.95, radius: 1.25, height: 0.21 },
    { x:  0.95, z: -0.75, radius: 1.25, height: 0.21 },
    { x:  2.75, z: -3.20, radius: 1.75, height: 0.17 },
    { x: -2.85, z: -3.10, radius: 1.70, height: 0.17 },
  ];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const r = i < 8 ? (1.15 + rand() * 2.4) : (3.4 + rand() * 6.2);
    drifts.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      radius: i < 8 ? (1.15 + rand() * 1.25) : (1.35 + rand() * 1.85),
      height: i < 8 ? (0.14 + rand() * 0.08) : (0.08 + rand() * 0.06),
    });
  }

  const instPos = new Float32Array(count * 4);
  const instMeta = new Float32Array(count * 4);

  let p = 0;
  let m = 0;
  let placed = 0;
  let attempts = 0;

  while (placed < count && attempts < count * 4) {
    attempts++;
    let wx, wz, pileLift;

    if (rand() < 0.74) {
      // Nestled inside a lush fallen leaf drift/pile
      const d = drifts[Math.floor(rand() * drifts.length)];
      const a = rand() * Math.PI * 2;
      const frac = Math.pow(rand(), 0.70);
      const r = frac * d.radius;
      wx = d.x + Math.cos(a) * r;
      wz = d.z + Math.sin(a) * r;
      // Soft mound profile: thicker toward the center of the leaf pile so leaves visually heap up
      pileLift = 0.035 + (1.0 - frac * frac) * d.height + rand() * 0.04;
    } else {
      // Scattered across the canopy ring and meadow
      const a = rand() * Math.PI * 2;
      const r = 0.62 + Math.pow(rand(), 1.18) * 14.0;
      wx = Math.cos(a) * r;
      wz = Math.sin(a) * r;
      const underTree = Math.exp(-(r * r) / 18.0);
      pileLift = 0.03 + underTree * 0.095 + rand() * 0.04;
    }

    const dTrunk = Math.hypot(wx, wz);
    if (dTrunk < 0.42 || dTrunk > 17.5) continue;

    const leafSize = 0.095 + rand() * 0.075;
    const yaw = rand() * Math.PI * 2;
    const colorSeed = rand();
    // Leaves closer to the tree settle slightly earlier, outer drifts accumulate as Autumn deepens
    const stagger = Math.min(1.0, Math.max(0.0, (dTrunk / 18.0) * 0.25 + rand() * 0.75));
    const tiltSeed = rand();

    instPos[p++] = wx;
    instPos[p++] = wz;
    instPos[p++] = pileLift;
    instPos[p++] = yaw;

    instMeta[m++] = leafSize;
    instMeta[m++] = colorSeed;
    instMeta[m++] = stagger;
    instMeta[m++] = tiltSeed;
    placed++;
  }

  return {
    instPos: instPos.subarray(0, placed * 4),
    instMeta: instMeta.subarray(0, placed * 4),
    count: placed,
  };
}

// ---------------------------------------------------------------------------
// 6. Sculpted 3D Winter Snowman (with per-part staged organic snow-rise metadata)
//    partMeta = vec4(stageStart, matId, anchorY, aux)
//    matId: 0=snow, 1=crimson knitted scarf, 2=glossy coal, 3=carrot, 4=twig wood, 5=hat wool, 6=hat ribbon
// ---------------------------------------------------------------------------
export function createSnowmanData() {
  const pos = [];
  const norm = [];
  const meta = [];
  const idx = [];

  const appendEllipsoid = (cx, cy, cz, rx, ry, rz, latSegs, lonSegs, stage, matId, anchorY, lumpi = 0.0, aux = 0.0) => {
    const base = pos.length / 3;
    for (let lat = 0; lat <= latSegs; lat++) {
      const v = lat / latSegs;
      const phi = v * Math.PI;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      for (let lon = 0; lon <= lonSegs; lon++) {
        const u = lon / lonSegs;
        const theta = u * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);

        const vx = sp * ct;
        const vy = cp;
        const vz = sp * st;

        // Subtle organic hand-packed snow lumpiness
        const bump = lumpi > 0
          ? 1.0 + lumpi * (
              Math.sin(vx * 5.3 + cy * 3.1) * Math.cos(vz * 4.7 - cy * 2.2) * 0.65 +
              Math.cos(vy * 6.4 + vx * 3.8) * 0.35
            )
          : 1.0;

        pos.push(cx + vx * rx * bump, cy + vy * ry * bump, cz + vz * rz * bump);

        let nx = vx / rx, ny = vy / ry, nz = vz / rz;
        const nl = Math.hypot(nx, ny, nz) || 1;
        norm.push(nx / nl, ny / nl, nz / nl);
        meta.push(stage, matId, anchorY, aux);
      }
    }
    const stride = lonSegs + 1;
    for (let lat = 0; lat < latSegs; lat++) {
      for (let lon = 0; lon < lonSegs; lon++) {
        const a = base + lat * stride + lon;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, b, c,  b, d, c);
      }
    }
  };

  // Helper: tilted cylinder/frustum (for hat brim, hat crown, ribbon, carrot nose)
  const appendFrustum = (p0, p1, r0, r1, segs, stage, matId, anchorY, aux = 0.0, capStart = true, capEnd = true) => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    const ax = dx / len, ay = dy / len, az = dz / len;
    const ref = Math.abs(ay) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let rx = ay * ref[2] - az * ref[1];
    let ry = az * ref[0] - ax * ref[2];
    let rz = ax * ref[1] - ay * ref[0];
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const bx = ay * rz - az * ry;
    const by = az * rx - ax * rz;
    const bz = ax * ry - ay * rx;

    const slope = (r0 - r1) / len;
    const base = pos.length / 3;

    for (let ring = 0; ring <= 1; ring++) {
      const c = ring === 0 ? p0 : p1;
      const rad = ring === 0 ? r0 : r1;
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const dirX = rx * ca + bx * sa;
        const dirY = ry * ca + by * sa;
        const dirZ = rz * ca + bz * sa;
        pos.push(c[0] + dirX * rad, c[1] + dirY * rad, c[2] + dirZ * rad);

        let nx = dirX + ax * slope;
        let ny = dirY + ay * slope;
        let nz = dirZ + az * slope;
        const nl = Math.hypot(nx, ny, nz) || 1;
        norm.push(nx / nl, ny / nl, nz / nl);
        meta.push(stage, matId, anchorY, aux);
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < segs; i++) {
      const a = base + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, b, c,  b, d, c);
    }

    if (capStart) {
      const cIdx = pos.length / 3;
      pos.push(p0[0], p0[1], p0[2]);
      norm.push(-ax, -ay, -az);
      meta.push(stage, matId, anchorY, aux);
      const ringBase = pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        pos.push(p0[0] + (rx * ca + bx * sa) * r0, p0[1] + (ry * ca + by * sa) * r0, p0[2] + (rz * ca + bz * sa) * r0);
        norm.push(-ax, -ay, -az);
        meta.push(stage, matId, anchorY, aux);
      }
      for (let i = 0; i < segs; i++) {
        idx.push(cIdx, ringBase + i + 1, ringBase + i);
      }
    }

    if (capEnd) {
      const cIdx = pos.length / 3;
      pos.push(p1[0], p1[1], p1[2]);
      norm.push(ax, ay, az);
      meta.push(stage, matId, anchorY, aux);
      const ringBase = pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        pos.push(p1[0] + (rx * ca + bx * sa) * r1, p1[1] + (ry * ca + by * sa) * r1, p1[2] + (rz * ca + bz * sa) * r1);
        norm.push(ax, ay, az);
        meta.push(stage, matId, anchorY, aux);
      }
      for (let i = 0; i < segs; i++) {
        idx.push(cIdx, ringBase + i, ringBase + i + 1);
      }
    }
  };

  // Helper: cozy knitted torus scarf around neck
  const appendTorus = (cy, majorR, minorR, majorSegs, minorSegs, stage, matId, anchorY) => {
    const base = pos.length / 3;
    for (let i = 0; i <= majorSegs; i++) {
      const u = (i / majorSegs) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j <= minorSegs; j++) {
        const v = (j / minorSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        // Subtle gentle organic scarf fold wave
        const wave = 1.0 + 0.06 * Math.sin(u * 5.0 + 0.4);
        const rr = majorR + minorR * cv * wave;
        const px = cu * rr;
        const py = cy + sv * minorR * 1.15;
        const pz = su * rr;
        pos.push(px, py, pz);

        const nx = cu * cv, ny = sv, nz = su * cv;
        const nl = Math.hypot(nx, ny, nz) || 1;
        norm.push(nx / nl, ny / nl, nz / nl);
        meta.push(stage, matId, anchorY, 0.0);
      }
    }
    const stride = minorSegs + 1;
    for (let i = 0; i < majorSegs; i++) {
      for (let j = 0; j < minorSegs; j++) {
        const a = base + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, b, c,  b, d, c);
      }
    }
  };

  // Helper: curved draped scarf tail (smooth ribbon tube with wind-flutter aux along length)
  const appendScarfTail = (p0, p1, p2, p3, w0, w1, thick, segs, stage, matId, anchorY) => {
    const base = pos.length / 3;
    const ringPts = 6;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const center = evalCubicBezier(p0, p1, p2, p3, t);
      const tan = evalCubicBezierTangent(p0, p1, p2, p3, t);
      const ref = [1, 0, 0];
      let side = [
        tan[1] * ref[2] - tan[2] * ref[1],
        tan[2] * ref[0] - tan[0] * ref[2],
        tan[0] * ref[1] - tan[1] * ref[0],
      ];
      let sl = Math.hypot(side[0], side[1], side[2]) || 1;
      side = [side[0] / sl, side[1] / sl, side[2] / sl];
      const flat = [
        side[1] * tan[2] - side[2] * tan[1],
        side[2] * tan[0] - side[0] * tan[2],
        side[0] * tan[1] - side[1] * tan[0],
      ];
      const w = w0 + (w1 - w0) * t;
      for (let j = 0; j <= ringPts; j++) {
        const ang = (j / ringPts) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const ox = flat[0] * ca * w + side[0] * sa * thick;
        const oy = flat[1] * ca * w + side[1] * sa * thick;
        const oz = flat[2] * ca * w + side[2] * sa * thick;
        pos.push(center[0] + ox, center[1] + oy, center[2] + oz);
        let nx = flat[0] * ca / w + side[0] * sa / thick;
        let ny = flat[1] * ca / w + side[1] * sa / thick;
        let nz = flat[2] * ca / w + side[2] * sa / thick;
        const nl = Math.hypot(nx, ny, nz) || 1;
        norm.push(nx / nl, ny / nl, nz / nl);
        // aux > 0 signals wind-flutter weight on the hanging scarf tip
        meta.push(stage, matId, anchorY, t * t);
      }
    }
    const stride = ringPts + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < ringPts; j++) {
        const a = base + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, b, c,  b, d, c);
      }
    }
  };

  // --- Stage 1: Compact pillowy snow-collar blending seamlessly into the sloped meadow ---
  appendEllipsoid(0.0, -0.02, 0.0, 0.66, 0.22, 0.65, 10, 20, 0.00, 0.0, 0.00, 0.04);

  // --- Stage 1b: Bottom snowball ---
  appendEllipsoid(0.0, 0.42, 0.0, 0.56, 0.49, 0.55, 16, 24, 0.08, 0.0, 0.02, 0.035);

  // --- Stage 2: Middle torso snowball ---
  appendEllipsoid(0.0, 1.07, 0.0, 0.40, 0.37, 0.39, 14, 22, 0.22, 0.0, 0.72, 0.032);

  // --- Stage 3: Head snowball ---
  appendEllipsoid(0.0, 1.60, 0.01, 0.28, 0.26, 0.28, 14, 20, 0.36, 0.0, 1.36, 0.025);

  // --- Stage 3b: Cozy knitted crimson scarf around neck + two gently draped tails ---
  appendTorus(1.37, 0.28, 0.072, 24, 10, 0.34, 1.0, 1.36);
  appendScarfTail(
    [0.14, 1.35, 0.26], [0.22, 1.20, 0.38], [0.26, 1.02, 0.42], [0.29, 0.84, 0.41],
    0.068, 0.082, 0.026, 8, 0.36, 1.0, 1.35
  );
  appendScarfTail(
    [0.08, 1.34, 0.28], [0.12, 1.21, 0.39], [0.14, 1.09, 0.43], [0.16, 0.96, 0.43],
    0.058, 0.068, 0.022, 7, 0.38, 1.0, 1.35
  );

  // --- Stage 4: Twig arms (forked dark-wood branches with playful welcoming pose) ---
  // Left arm (+X)
  appendFrustum([0.34, 1.14, 0.03], [0.84, 1.38, 0.14], 0.026, 0.014, 7, 0.48, 4.0, 1.14);
  appendFrustum([0.70, 1.31, 0.11], [0.92, 1.54, 0.18], 0.015, 0.008, 6, 0.50, 4.0, 1.14);
  appendFrustum([0.76, 1.34, 0.12], [0.96, 1.33, 0.22], 0.013, 0.007, 6, 0.50, 4.0, 1.14);
  // Right arm (-X)
  appendFrustum([-0.34, 1.15, 0.03], [-0.82, 1.44, 0.16], 0.026, 0.014, 7, 0.48, 4.0, 1.15);
  appendFrustum([-0.68, 1.36, 0.12], [-0.90, 1.60, 0.21], 0.015, 0.008, 6, 0.50, 4.0, 1.15);
  appendFrustum([-0.75, 1.40, 0.14], [-0.94, 1.42, 0.25], 0.013, 0.007, 6, 0.50, 4.0, 1.15);

  // --- Stage 4b: Coal torso buttons ---
  appendEllipsoid(0.0, 1.21, 0.37, 0.032, 0.032, 0.024, 6, 10, 0.44, 2.0, 1.07);
  appendEllipsoid(0.0, 1.06, 0.39, 0.034, 0.034, 0.024, 6, 10, 0.46, 2.0, 1.07);
  appendEllipsoid(0.0, 0.91, 0.37, 0.032, 0.032, 0.024, 6, 10, 0.48, 2.0, 1.07);

  // --- Stage 5: Charming smiling face (coal eyes, carrot nose, pebble smile) ---
  appendEllipsoid( 0.095, 1.67, 0.245, 0.029, 0.031, 0.025, 6, 10, 0.52, 2.0, 1.60);
  appendEllipsoid(-0.095, 1.67, 0.245, 0.029, 0.031, 0.025, 6, 10, 0.52, 2.0, 1.60);

  // Tapered orange carrot nose
  appendFrustum([0.0, 1.60, 0.26], [0.02, 1.575, 0.53], 0.044, 0.008, 10, 0.54, 3.0, 1.60);

  // 5 little coal smile pebbles in a gentle warm grin
  const smilePts = [
    [-0.105, 1.535, 0.245],
    [-0.055, 1.508, 0.262],
    [ 0.000, 1.498, 0.268],
    [ 0.055, 1.508, 0.262],
    [ 0.105, 1.535, 0.245],
  ];
  for (let i = 0; i < smilePts.length; i++) {
    const sp = smilePts[i];
    appendEllipsoid(sp[0], sp[1], sp[2], 0.019, 0.019, 0.016, 5, 8, 0.56 + i * 0.01, 2.0, 1.60);
  }

  // --- Stage 6: Jaunty tilted vintage top hat + crimson ribbon + fresh snow dusting ---
  // Slight charming tilt toward -X
  const tiltX = -0.14;
  const tiltZ = -0.05;
  const hatPt = (h) => [0.02 + tiltX * h, 1.82 + h, 0.01 + tiltZ * h];
  // Hat brim
  appendFrustum(hatPt(0.00), hatPt(0.035), 0.34, 0.33, 20, 0.62, 5.0, 1.82, -1.0);
  // Crimson hat ribbon band
  appendFrustum(hatPt(0.032), hatPt(0.115), 0.218, 0.220, 20, 0.64, 6.0, 1.82, -1.0);
  // Hat crown
  appendFrustum(hatPt(0.112), hatPt(0.36), 0.212, 0.236, 20, 0.64, 5.0, 1.82, -1.0);
  // Pillowy dusting of snow on top of the hat!
  const topC = hatPt(0.37);
  appendEllipsoid(topC[0], topC[1], topC[2], 0.225, 0.055, 0.225, 8, 16, 0.68, 0.0, 1.82, 0.04, -1.0);

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    partMeta: new Float32Array(meta),
    indices: new Uint16Array(idx),
  };
}

// ---------------------------------------------------------------------------
// 7. Winter Christmas Tree Classic Decorations:
//    - 58 Glossy 3D Ornaments (Ruby Crimson, Burnished Gold, Pearlescent Champagne)
//    - Sculpted 3D Faceted Golden Star Topper
//    - 240 Warm Twinkling Spiral Fairy Lights
// ---------------------------------------------------------------------------
export function createChristmasDecorData() {
  const rand = createRNG(12252026);
  const pos = [];
  const norm = [];
  const centerStage = []; // (cx, cy, cz, stageStart)
  const matColor = [];    // (matId: 0=ruby, 1=gold, 2=champagne, 3=cap-gold, 4=star-gold)
  const idx = [];

  const appendBauble = (cx, cy, cz, radius, stageStart, matId) => {
    const latSegs = 8;
    const lonSegs = 12;
    const base = pos.length / 3;
    for (let lat = 0; lat <= latSegs; lat++) {
      const phi = (lat / latSegs) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let lon = 0; lon <= lonSegs; lon++) {
        const theta = (lon / lonSegs) * Math.PI * 2;
        const nx = sp * Math.cos(theta);
        const ny = cp;
        const nz = sp * Math.sin(theta);
        pos.push(cx + nx * radius, cy + ny * radius, cz + nz * radius);
        norm.push(nx, ny, nz);
        centerStage.push(cx, cy, cz, stageStart);
        matColor.push(matId);
      }
    }
    const stride = lonSegs + 1;
    for (let lat = 0; lat < latSegs; lat++) {
      for (let lon = 0; lon < lonSegs; lon++) {
        const a = base + lat * stride + lon;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, b, c,  b, d, c);
      }
    }

    // Tiny golden ornament cap atop the bauble
    const capY0 = cy + radius * 0.88;
    const capY1 = cy + radius * 1.18;
    const capR = radius * 0.28;
    const capSegs = 6;
    const cBase = pos.length / 3;
    for (let ring = 0; ring <= 1; ring++) {
      const y = ring === 0 ? capY0 : capY1;
      for (let i = 0; i <= capSegs; i++) {
        const a = (i / capSegs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(cx + ca * capR, y, cz + sa * capR);
        norm.push(ca, 0.2, sa);
        centerStage.push(cx, cy, cz, stageStart);
        matColor.push(3.0);
      }
    }
    const cStride = capSegs + 1;
    for (let i = 0; i < capSegs; i++) {
      const a = cBase + i;
      const b = a + 1;
      const c = a + cStride;
      const d = c + 1;
      idx.push(a, c, b,  b, c, d);
    }
  };

  // Spiral 58 classic glossy baubles evenly around the conical pine tree (bottom -> upper tiers)
  const baubleCount = 58;
  const goldenAng = 2.39996323;
  for (let i = 0; i < baubleCount; i++) {
    // Weighted toward wider lower tiers so visual density stays balanced top-to-bottom
    const u = i / (baubleCount - 1);
    const hFrac = 0.08 + (1.0 - Math.sqrt(1.0 - u * 0.92)) * 0.80;
    const y = 0.68 + hFrac * 4.00;
    const theta = i * goldenAng + (rand() - 0.5) * 0.28;
    const r = christmasConeRadius(y, theta) * (1.06 + rand() * 0.04) + 0.09;
    const cx = Math.cos(theta) * r;
    const cz = Math.sin(theta) * r;
    const radius = (0.082 + rand() * 0.026) * (0.78 + 0.34 * (1.0 - hFrac));
    // Stagger emergence smoothly bottom-to-top across _Seasons.w [0.58 -> 0.86]
    const stageStart = 0.58 + hFrac * 0.20 + rand() * 0.04;
    // Classic palette distribution: ~44% ruby crimson, ~34% burnished gold, ~22% champagne pearl
    const matPick = i % 9;
    const matId = matPick < 4 ? 0.0 : matPick < 7 ? 1.0 : 2.0;
    appendBauble(cx, y, cz, radius, stageStart, matId);
  }

  // Sculpted 3D faceted 5-pointed golden star topper perched at the Christmas tree peak!
  const starY = 4.92;
  const starStage = 0.72;
  const outerR = 0.34;
  const innerR = 0.135;
  const halfDepth = 0.095;
  const starPts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    starPts.push([Math.cos(a) * r, starY + Math.sin(a) * r, 0.0]);
  }
  const addStarTri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const base = pos.length / 3;
    for (const p of [a, b, c]) {
      pos.push(p[0], p[1], p[2]);
      norm.push(nx, ny, nz);
      centerStage.push(0.0, starY, 0.0, starStage);
      matColor.push(4.0);
    }
    idx.push(base, base + 1, base + 2);
  };
  const frontApex = [0.0, starY, halfDepth];
  const backApex = [0.0, starY, -halfDepth];
  for (let i = 0; i < 10; i++) {
    const pA = starPts[i];
    const pB = starPts[(i + 1) % 10];
    addStarTri(frontApex, pA, pB);
    addStarTri(backApex, pB, pA);
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    centerStage: new Float32Array(centerStage),
    matIds: new Float32Array(matColor),
    indices: new Uint16Array(idx),
  };
}

// 240 warm twinkling fairy light bulbs draped in graceful spiral garlands around the Christmas tree
export function createChristmasLightsData(count = 240) {
  const rand = createRNG(12240025);
  const instPosSize = new Float32Array(count * 4); // (x, y, z, bulbSize)
  const instMeta = new Float32Array(count * 4);    // (stageStart, phase, colorVariant, heightFrac)

  const turns = 6.2;
  let p = 0;
  let m = 0;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    // Slightly denser toward the broader bottom tiers
    const hFrac = 0.04 + (1.0 - Math.sqrt(1.0 - t * 0.94)) * 0.91;
    const baseY = 0.68 + hFrac * 4.00;
    const theta = t * Math.PI * 2 * turns + (rand() - 0.5) * 0.14;
    // Gentle garland drape catenary wave between pine boughs
    const swagDip = Math.sin(theta * 5.0) * 0.065 * (1.0 - hFrac * 0.5);
    const y = baseY + swagDip;
    const r = christmasConeRadius(y, theta) * (1.08 + rand() * 0.03) + 0.11;

    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const size = (0.062 + rand() * 0.028) * (0.78 + 0.30 * (1.0 - hFrac));

    // Bottom-to-top magical lighting cascade across _Seasons.w [0.55 -> 0.86]
    const stageStart = 0.55 + hFrac * 0.22 + rand() * 0.04;
    const phase = rand() * Math.PI * 2;
    const colorVariant = rand();

    instPosSize[p++] = x;
    instPosSize[p++] = y;
    instPosSize[p++] = z;
    instPosSize[p++] = size;

    instMeta[m++] = stageStart;
    instMeta[m++] = phase;
    instMeta[m++] = colorVariant;
    instMeta[m++] = hFrac;
  }

  return {
    corners: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    instPosSize,
    instMeta,
    count,
  };
}


