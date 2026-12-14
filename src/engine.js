import {
  mat4Identity,
  mat4Multiply,
  mat4Perspective,
  mat4LookAt,
  mat4Invert,
  mat4FromTRS,
  unprojectRay,
} from './math.js';
import {
  PARTICLE_SIM_VERT,
  PARTICLE_SIM_FRAG,
  SKY_VERT,
  SKY_FRAG,
  TERRAIN_VERT,
  TERRAIN_FRAG,
  GRASS_VERT,
  GRASS_FRAG,
  FLOWER_VERT,
  FLOWER_FRAG,
  FALLEN_LEAF_VERT,
  FALLEN_LEAF_FRAG,
  SNOWMAN_VERT,
  SNOWMAN_FRAG,
  CHRISTMAS_DECOR_VERT,
  CHRISTMAS_DECOR_FRAG,
  CHRISTMAS_LIGHT_VERT,
  CHRISTMAS_LIGHT_FRAG,
  TREE_VERT,
  TREE_FRAG,
  BLOSSOM_VERT,
  BLOSSOM_FRAG,
  GLOW_VERT,
  GLOW_FRAG,
  PARTICLE_VERT,
  PARTICLE_FRAG,
  PARTICLE_LIGHTMAP_VERT,
  PARTICLE_LIGHTMAP_FRAG,
  BLOOM_VERT,
  makeBloomFrag,
} from './shaders.js?v=10';
import {
  TERRAIN_SCALE,
  TERRAIN_OFFSET_Y,
  TERRAIN_OFFSET_Z,
  SNOWMAN_POS,
  SNOWMAN_YAW,
  generateTerrainMaps,
  sampleTerrainWorldY,
  createFullscreenTriangleData,
  createCubeData,
  createTerrainGridData,
  createCherryBlossomTreeData,
  createGrassBladeGeometryData,
  createGrassInstancesData,
  createFlowerGeometryData,
  createFlowerInstancesData,
  createFallenLeafGeometryData,
  createFallenLeafInstancesData,
  createSnowmanData,
  createChristmasDecorData,
  createChristmasLightsData,
  createGlowQuadData,
  generateGlowTextureData,
  createParticleRenderData,
  createParticleLightMapData,
} from './proceduralAssets.js?v=10';

export const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'];

const SEASON_PALETTES = {
  light: [
    [1.00, 0.56, 0.76], // Spring: sakura pink
    [0.36, 0.88, 0.44], // Summer: vibrant emerald
    [1.00, 0.46, 0.16], // Autumn: warm maple ember
    [0.64, 0.84, 1.00], // Winter: crisp snow-blue (shifts to warm gold as Christmas lights glow)
  ],
  lamp: [
    [1.00, 0.78, 0.88], // Spring: rosy pink
    [0.76, 1.00, 0.62], // Summer: firefly chartreuse
    [1.00, 0.74, 0.44], // Autumn: golden lantern
    [1.00, 0.82, 0.52], // Winter: warm Christmas lantern gold
  ],
  p0: [
    [1.00, 0.42, 0.68],
    [0.24, 0.82, 0.34],
    [0.95, 0.22, 0.14],
    [0.74, 0.88, 1.00],
  ],
  p1: [
    [1.00, 0.72, 0.85],
    [0.56, 0.95, 0.38],
    [1.00, 0.48, 0.16],
    [0.90, 0.96, 1.00],
  ],
  p2: [
    [1.00, 0.93, 0.96],
    [0.88, 1.00, 0.55],
    [1.00, 0.82, 0.30],
    [1.00, 1.00, 1.00],
  ],
};

function blendSeasonVec3(table, s, out) {
  out[0] = table[0][0] * s[0] + table[1][0] * s[1] + table[2][0] * s[2] + table[3][0] * s[3];
  out[1] = table[0][1] * s[0] + table[1][1] * s[1] + table[2][1] * s[2] + table[3][1] * s[3];
  out[2] = table[0][2] * s[0] + table[1][2] * s[1] + table[2][2] * s[2] + table[3][2] * s[3];
  return out;
}

function compileShader(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`Shader compile error:\n${info}\n${source.slice(0, 300)}`);
  }
  return s;
}

function createProgram(gl, vertSrc, fragSrc, attribBindings = {}) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  for (const [name, loc] of Object.entries(attribBindings)) {
    gl.bindAttribLocation(prog, loc, name);
  }
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error:\n${info}`);
  }
  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(prog, info.name);
  }
  return { program: prog, uniforms };
}

function createFBO(gl, width, height, { internalFormat, format, type, filter, wrap, depth = false }) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  let rbo = null;
  if (depth) {
    rbo = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
  }

  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`Framebuffer incomplete: 0x${status.toString(16)} (${width}x${height})`);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, rbo, width, height };
}

function destroyFBO(gl, target) {
  if (!target) return;
  if (target.fbo) gl.deleteFramebuffer(target.fbo);
  if (target.tex) gl.deleteTexture(target.tex);
  if (target.rbo) gl.deleteRenderbuffer(target.rbo);
}

const DEFAULT_ORBIT = {
  azimuth: -0.10,
  elevation: -0.06,
  distance: 10.6,
};

const ORBIT_LIMITS = {
  minElevation: -0.18,
  maxElevation: 1.08,
  minDistance: 3.4,
  maxDistance: 18.5,
};

export class ParticleSceneEngine {
  constructor(canvas, { onSeasonChange = null, onSeasonProgress = null } = {}) {
    this.canvas = canvas;
    this.onSeasonChange = onSeasonChange;
    this.onSeasonProgress = onSeasonProgress;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported in this browser.');
    }
    this.gl = gl;

    this.extFloat = gl.getExtension('EXT_color_buffer_float');
    this.extHalfFloat = gl.getExtension('EXT_color_buffer_half_float');
    if (!this.extFloat && !this.extHalfFloat) {
      throw new Error('WebGL2 float/half-float render targets are not supported.');
    }
    this.hdrInternalFormat = gl.RGBA16F;
    this.simInternalFormat = this.extFloat ? gl.RGBA32F : gl.RGBA16F;

    this.params = {
      inertia: 0.95,
      mouseAttract: 0.92,
      curlFrequency: 0.22,
      curlAmplitude: 0.48,
      windStrength: 0.85,
      aging: 0.24,
      spread: 10.5,
      pointSize: 0.115,
      brightness: 0.16,
      bloomThreshold: 0.14,
      bloomStrength: 0.54,
      fogDensity: 0.024,
      cursorLampEnabled: true,
      cursorLampIntensity: 1.25,
      autoOrbit: false,
      autoSeason: false,
      dayMode: false,
      debugMode: 0,
      rushTarget: 0,
    };

    // Continuous Day/Night & 4-Season time-flow state
    // seasonPos flows continuously across 0 (Spring) -> 1 (Summer) -> 2 (Autumn) -> 3 (Winter) -> 4 (Spring)
    this.dayAmount = 0.0;
    this.activeSeasonIndex = 0; // 0=spring, 1=summer, 2=autumn, 3=winter
    this.seasonPos = 0.0;
    this.targetSeasonPos = 0.0;
    this.seasonEaseSpeed = 3.2;
    this.seasons = new Float32Array([1, 0, 0, 0]);
    this.transitionTimer = 0;
    this.transitionDuration = 1.8;
    this.transitionWindPulse = 0;
    this.scrollWindPulse = 0;

    // Reusable color scratch buffers
    this._lightColor = new Float32Array(3);
    this._lampColor = new Float32Array(3);
    this._p0 = new Float32Array(3);
    this._p1 = new Float32Array(3);
    this._p2 = new Float32Array(3);

    // 360° spherical orbit state focused on the tree
    this.orbit = {
      azimuth: DEFAULT_ORBIT.azimuth,
      elevation: DEFAULT_ORBIT.elevation,
      distance: DEFAULT_ORBIT.distance,
      targetAzimuth: DEFAULT_ORBIT.azimuth,
      targetElevation: DEFAULT_ORBIT.elevation,
      targetDistance: DEFAULT_ORBIT.distance,
    };
    this.isDragging = false;
    this.camPos = [0, 0, -10.6];
    this.focusTarget = [0, 0.3, 0];

    this.terrainWorld = new Float32Array([
      TERRAIN_SCALE, 0, 0, 0,
      0, TERRAIN_SCALE, 0, 0,
      0, 0, TERRAIN_SCALE, 0,
      0, TERRAIN_OFFSET_Y, TERRAIN_OFFSET_Z, 1,
    ]);
    this.terrainInverse = mat4Invert(this.terrainWorld);

    this.pointerNDC = [0, 0];
    this.pointerSmooth = [0, 0];
    this.pointerActive = false;
    this.mouseAttractor = [-1.8, 1.0, -2.0];
    this.cursorLampPos = [0, -1.5, -2.0];
    this.cursorLampOn = 0;
    this.rush = 0;
    this.resetNextFrame = false;

    this.frame = 0;
    this.time = 0;
    this.lastTime = 0;
    this.running = false;
    this.rafId = 0;

    this.vpHistory = [mat4Identity(), mat4Identity(), mat4Identity()];
    this.projMat = mat4Identity();
    this.viewMat = mat4Identity();
    this.invVP = mat4Identity();
    this.glowWorld = mat4Identity();

    this.width = 1;
    this.height = 1;
    this.sceneFBO = null;
    this.bloomFBOs = [];
    this.particleLightFBO = null;
    this.posFBOs = [];
    this.posIndex = 0;

    this._initPrograms();
    this._initTextures();
    this._initTreePlacement();
    this._initGeometry();
    this._initStaticFBOs();
    this.resize();
  }

  _initPrograms() {
    const gl = this.gl;
    this.progs = {
      sim: createProgram(gl, PARTICLE_SIM_VERT, PARTICLE_SIM_FRAG, { aPos: 0, aUV0: 1 }),
      sky: createProgram(gl, SKY_VERT, SKY_FRAG, { aPos: 0 }),
      terrain: createProgram(gl, TERRAIN_VERT, TERRAIN_FRAG, { aPos: 0, aUV0: 1 }),
      grass: createProgram(gl, GRASS_VERT, GRASS_FRAG, { aPos: 0, aInstancePos: 1, aInstanceMeta: 2 }),
      flowers: createProgram(gl, FLOWER_VERT, FLOWER_FRAG, { aPos: 0, aUVType: 1, aInstancePos: 2, aInstanceMeta: 3 }),
      fallenLeaves: createProgram(gl, FALLEN_LEAF_VERT, FALLEN_LEAF_FRAG, { aPos: 0, aUV: 1, aInstancePos: 2, aInstanceMeta: 3 }),
      snowman: createProgram(gl, SNOWMAN_VERT, SNOWMAN_FRAG, { aPos: 0, aNormal: 1, aPartMeta: 2 }),
      christmasDecor: createProgram(gl, CHRISTMAS_DECOR_VERT, CHRISTMAS_DECOR_FRAG, { aPos: 0, aNormal: 1, aCenterStage: 2, aMatId: 3 }),
      christmasLights: createProgram(gl, CHRISTMAS_LIGHT_VERT, CHRISTMAS_LIGHT_FRAG, { aCorner: 0, aInstPosSize: 1, aInstMeta: 2 }),
      tree: createProgram(gl, TREE_VERT, TREE_FRAG, {
        aPos0: 0, aPos1: 1, aPos2: 2, aPos3: 3,
        aNorm0: 4, aNorm1: 5, aNorm2: 6, aNorm3: 7,
        aColor: 8,
      }),
      blossoms: createProgram(gl, BLOSSOM_VERT, BLOSSOM_FRAG, {
        aCorner: 0,
        aInstPosSize0: 1, aInstPosSize1: 2, aInstPosSize2: 3, aInstPosSize3: 4,
        aInstColorRot: 5,
      }),
      glow: createProgram(gl, GLOW_VERT, GLOW_FRAG, { aPos: 0, aUV0: 2 }),
      particles: createProgram(gl, PARTICLE_VERT, PARTICLE_FRAG, { aData: 0 }),
      particleLight: createProgram(gl, PARTICLE_LIGHTMAP_VERT, PARTICLE_LIGHTMAP_FRAG, { aUV: 0 }),
      bloomFirst: createProgram(gl, BLOOM_VERT, makeBloomFrag('first'), { aPos: 0, aUV0: 1 }),
      bloomBlur: createProgram(gl, BLOOM_VERT, makeBloomFrag('blur'), { aPos: 0, aUV0: 1 }),
      bloomLast: createProgram(gl, BLOOM_VERT, makeBloomFrag('last'), { aPos: 0, aUV0: 1 }),
    };
  }

  _initTreePlacement() {
    const groundY = this.treeBaseY;
    this.treeWorld = new Float32Array([
      1.06, 0, 0, 0,
      0, 1.06, 0, 0,
      0, 0, 1.06, 0,
      0, groundY - 0.04, 0, 1,
    ]);
    this.focusTarget = [0, groundY + 2.15, 0];
    this.crownLightPos = [0, groundY + 2.65, 0];

    const snowmanGroundY = sampleTerrainWorldY(
      this.terrainHeights,
      this.terrainMapSize,
      SNOWMAN_POS[0],
      SNOWMAN_POS[1]
    );
    const snowmanScale = 0.78;
    this.snowmanWorld = mat4FromTRS(
      SNOWMAN_POS[0],
      snowmanGroundY - 0.10,
      SNOWMAN_POS[1],
      0,
      SNOWMAN_YAW,
      0,
      snowmanScale,
      snowmanScale,
      snowmanScale
    );
  }

  _createVAO(attribs, indices = null) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const a of attribs) {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, a.data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(a.loc);
      gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, 0, 0);
      if (a.divisor) {
        gl.vertexAttribDivisor(a.loc, a.divisor);
      }
    }
    let indexType = null;
    let count = 0;
    if (indices) {
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      indexType = indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      count = indices.length;
    }
    gl.bindVertexArray(null);
    return { vao, count, indexType };
  }

  _initGeometry() {
    const fsTri = createFullscreenTriangleData();
    this.fsTriMesh = this._createVAO([
      { loc: 0, size: 3, data: fsTri.positions },
      { loc: 1, size: 2, data: fsTri.uvs },
    ], fsTri.indices);

    const cube = createCubeData();
    this.cubeMesh = this._createVAO([
      { loc: 0, size: 3, data: cube.positions },
    ], cube.indices);

    const terrain = createTerrainGridData(256);
    this.terrainMesh = this._createVAO([
      { loc: 0, size: 3, data: terrain.positions },
      { loc: 1, size: 2, data: terrain.uvs },
    ], terrain.indices);

    const grassBlade = createGrassBladeGeometryData();
    const grassInst = createGrassInstancesData(60000);
    this.grassMesh = this._createVAO([
      { loc: 0, size: 3, data: grassBlade.positions },
      { loc: 1, size: 4, data: grassInst.instPos, divisor: 1 },
      { loc: 2, size: 4, data: grassInst.instMeta, divisor: 1 },
    ], grassBlade.indices);
    this.grassInstanceCount = grassInst.count;

    // Spring & Autumn instanced 3D wildflowers (lightweight 16-tri blossom + stem)
    const flowerGeo = createFlowerGeometryData();
    const springFlowerInst = createFlowerInstancesData(1450, 'spring');
    this.springFlowerMesh = this._createVAO([
      { loc: 0, size: 3, data: flowerGeo.positions },
      { loc: 1, size: 3, data: flowerGeo.uvType },
      { loc: 2, size: 4, data: springFlowerInst.instPos, divisor: 1 },
      { loc: 3, size: 4, data: springFlowerInst.instMeta, divisor: 1 },
    ], flowerGeo.indices);
    this.springFlowerCount = springFlowerInst.count;

    const autumnFlowerInst = createFlowerInstancesData(1150, 'autumn');
    this.autumnFlowerMesh = this._createVAO([
      { loc: 0, size: 3, data: flowerGeo.positions },
      { loc: 1, size: 3, data: flowerGeo.uvType },
      { loc: 2, size: 4, data: autumnFlowerInst.instPos, divisor: 1 },
      { loc: 3, size: 4, data: autumnFlowerInst.instMeta, divisor: 1 },
    ], flowerGeo.indices);
    this.autumnFlowerCount = autumnFlowerInst.count;

    // Piled & scattered 3D fallen autumn leaves
    const leafGeo = createFallenLeafGeometryData();
    const leafInst = createFallenLeafInstancesData(3600);
    this.fallenLeafMesh = this._createVAO([
      { loc: 0, size: 3, data: leafGeo.positions },
      { loc: 1, size: 2, data: leafGeo.uvs },
      { loc: 2, size: 4, data: leafInst.instPos, divisor: 1 },
      { loc: 3, size: 4, data: leafInst.instMeta, divisor: 1 },
    ], leafGeo.indices);
    this.fallenLeafCount = leafInst.count;

    // Sculpted 3D Winter Snowman
    const snowman = createSnowmanData();
    this.snowmanMesh = this._createVAO([
      { loc: 0, size: 3, data: snowman.positions },
      { loc: 1, size: 3, data: snowman.normals },
      { loc: 2, size: 4, data: snowman.partMeta },
    ], snowman.indices);

    // Classic Winter Christmas Tree Ornaments + Star Topper + 10 Wrapped 3D Gift Boxes
    const xmasDecor = createChristmasDecorData(this.terrainHeights, this.terrainMapSize, this.treeBaseY);
    this.christmasDecorMesh = this._createVAO([
      { loc: 0, size: 3, data: xmasDecor.positions },
      { loc: 1, size: 3, data: xmasDecor.normals },
      { loc: 2, size: 4, data: xmasDecor.centerStage },
      { loc: 3, size: 1, data: xmasDecor.matIds },
    ], xmasDecor.indices);

    // 660 Dense Warm Twinkling Candlelight Fairy Lights + Star Halo
    const xmasLights = createChristmasLightsData(660);
    this.christmasLightsMesh = this._createVAO([
      { loc: 0, size: 2, data: xmasLights.corners },
      { loc: 1, size: 4, data: xmasLights.instPosSize, divisor: 1 },
      { loc: 2, size: 4, data: xmasLights.instMeta, divisor: 1 },
    ], xmasLights.indices);
    this.christmasLightsCount = xmasLights.count;

    // 4-Season Continuous Morphing 3D Tree Trunk & Branches
    const tree = createCherryBlossomTreeData();
    this.treeMesh = this._createVAO([
      { loc: 0, size: 3, data: tree.positions0 },
      { loc: 1, size: 3, data: tree.positions1 },
      { loc: 2, size: 3, data: tree.positions2 },
      { loc: 3, size: 3, data: tree.positions3 },
      { loc: 4, size: 3, data: tree.normals0 },
      { loc: 5, size: 3, data: tree.normals1 },
      { loc: 6, size: 3, data: tree.normals2 },
      { loc: 7, size: 3, data: tree.normals3 },
      { loc: 8, size: 4, data: tree.colors },
    ], tree.indices);

    // 4-Season Continuous Morphing Canopy Foliage Sprigs (Sakura / Zelkova / Maple / Christmas Fir)
    const sprigs = tree.blossomSprigs;
    this.blossomMesh = this._createVAO([
      { loc: 0, size: 2, data: sprigs.corners },
      { loc: 1, size: 4, data: sprigs.instPosSize0, divisor: 1 },
      { loc: 2, size: 4, data: sprigs.instPosSize1, divisor: 1 },
      { loc: 3, size: 4, data: sprigs.instPosSize2, divisor: 1 },
      { loc: 4, size: 4, data: sprigs.instPosSize3, divisor: 1 },
      { loc: 5, size: 4, data: sprigs.instColorRot, divisor: 1 },
    ], sprigs.indices);
    this.blossomInstanceCount = sprigs.count;

    const glowQuad = createGlowQuadData();
    this.glowMesh = this._createVAO([
      { loc: 0, size: 3, data: glowQuad.positions },
      { loc: 2, size: 2, data: glowQuad.uvs },
    ], glowQuad.indices);

    const pRender = createParticleRenderData(32, 9);
    this.particleMesh = this._createVAO([
      { loc: 0, size: 4, data: pRender.data },
    ]);
    this.particleMesh.count = pRender.count;

    const pLight = createParticleLightMapData(32);
    this.particleLightMesh = this._createVAO([
      { loc: 0, size: 2, data: pLight.data },
    ]);
    this.particleLightMesh.count = pLight.count;
  }

  _initTextures() {
    const gl = this.gl;
    const terrainMaps = generateTerrainMaps(512);
    this.terrainHeights = terrainMaps.heights;
    this.terrainMapSize = terrainMaps.size;
    this.treeBaseY = terrainMaps.treeBaseY;

    this.texHeightMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texHeightMap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, terrainMaps.size, terrainMaps.size, 0, gl.RGBA, gl.FLOAT, terrainMaps.heightMapRGBA);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);

    const makeTex2D = (data, size, wrap, mipmap = true) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (mipmap) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      return t;
    };

    this.texLightMap = makeTex2D(terrainMaps.lightMapRGBA, terrainMaps.size, gl.CLAMP_TO_EDGE, true);
    this.texAlbedoMap = makeTex2D(terrainMaps.albedoRGBA, terrainMaps.size, gl.REPEAT, true);
    this.texRoughnessMap = makeTex2D(terrainMaps.roughnessRGBA, terrainMaps.size, gl.REPEAT, true);

    const glowTex = generateGlowTextureData(256);
    this.texGlow = makeTex2D(glowTex.data, glowTex.size, gl.CLAMP_TO_EDGE, false);
  }

  _initStaticFBOs() {
    const gl = this.gl;
    this.posFBOs = [0, 1, 2].map(() => createFBO(gl, 32, 32, {
      internalFormat: this.simInternalFormat,
      format: gl.RGBA,
      type: gl.FLOAT,
      filter: gl.NEAREST,
      wrap: gl.CLAMP_TO_EDGE,
    }));

    this.particleLightRes = 1024;
    this.particleLightFBO = createFBO(gl, this.particleLightRes, this.particleLightRes, {
      internalFormat: this.hdrInternalFormat,
      format: gl.RGBA,
      type: gl.FLOAT,
      filter: gl.LINEAR,
      wrap: gl.CLAMP_TO_EDGE,
    });
  }

  resize() {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.floor(this.canvas.clientHeight * dpr));
    if (w === this.width && h === this.height && this.sceneFBO) return;

    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;

    destroyFBO(gl, this.sceneFBO);
    for (const b of this.bloomFBOs) destroyFBO(gl, b);
    this.bloomFBOs = [];

    this.sceneFBO = createFBO(gl, w, h, {
      internalFormat: this.hdrInternalFormat,
      format: gl.RGBA,
      type: gl.FLOAT,
      filter: gl.LINEAR,
      wrap: gl.CLAMP_TO_EDGE,
      depth: true,
    });

    let bw = Math.max(2, Math.floor(w / 2));
    let bh = Math.max(2, Math.floor(h / 2));
    for (let i = 0; i < 8; i++) {
      this.bloomFBOs.push(createFBO(gl, bw, bh, {
        internalFormat: this.hdrInternalFormat,
        format: gl.RGBA,
        type: gl.FLOAT,
        filter: gl.LINEAR,
        wrap: gl.CLAMP_TO_EDGE,
      }));
      bw = Math.max(2, Math.floor(bw / 2));
      bh = Math.max(2, Math.floor(bh / 2));
    }
  }

  // --- Controls API ---
  setDragging(dragging) {
    this.isDragging = dragging;
  }

  orbitBy(deltaAzimuth, deltaElevation) {
    this.orbit.targetAzimuth += deltaAzimuth;
    this.orbit.targetElevation = Math.max(
      ORBIT_LIMITS.minElevation,
      Math.min(ORBIT_LIMITS.maxElevation, this.orbit.targetElevation + deltaElevation)
    );
  }

  zoomBy(factor) {
    this.orbit.targetDistance = Math.max(
      ORBIT_LIMITS.minDistance,
      Math.min(ORBIT_LIMITS.maxDistance, this.orbit.targetDistance * factor)
    );
  }

  resetCamera() {
    const twoPi = Math.PI * 2;
    const diff = ((this.orbit.azimuth - DEFAULT_ORBIT.azimuth + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
    this.orbit.azimuth = DEFAULT_ORBIT.azimuth + diff;
    this.orbit.targetAzimuth = DEFAULT_ORBIT.azimuth;
    this.orbit.targetElevation = DEFAULT_ORBIT.elevation;
    this.orbit.targetDistance = DEFAULT_ORBIT.distance;
  }

  setPointer(ndcX, ndcY, active = true) {
    this.pointerNDC[0] = ndcX;
    this.pointerNDC[1] = ndcY;
    this.pointerActive = active;
  }

  setRush(active) {
    this.params.rushTarget = active ? 1 : 0;
  }

  setDayMode(isDay, { immediate = false } = {}) {
    this.params.dayMode = Boolean(isDay);
    if (immediate) {
      this.dayAmount = this.params.dayMode ? 1.0 : 0.0;
    }
  }

  setSeason(index, { notify = false, immediate = false } = {}) {
    const clamped = ((index % 4) + 4) % 4;
    if (immediate) {
      this.seasonPos = clamped;
      this.targetSeasonPos = clamped;
      this.activeSeasonIndex = clamped;
      this.seasons.fill(0);
      this.seasons[clamped] = 1.0;
      if (this.onSeasonProgress) this.onSeasonProgress(clamped);
      if (notify && this.onSeasonChange) this.onSeasonChange(clamped);
      return;
    }
    const curMod = ((this.targetSeasonPos % 4) + 4) % 4;
    let diff = clamped - curMod;
    if (diff > 2) diff -= 4;
    if (diff < -2) diff += 4;
    // When jumping across two seasons (e.g. Spring -> Autumn), glide forward through the season in between
    if (Math.abs(diff + 2) < 1e-4) diff = 2;

    if (Math.abs(diff) > 1e-4 || clamped !== this.activeSeasonIndex) {
      this.targetSeasonPos += diff;
      this.seasonEaseSpeed = 2.45;
      this.transitionTimer = this.transitionDuration;
      if (notify && clamped !== this.activeSeasonIndex && this.onSeasonChange) {
        this.activeSeasonIndex = clamped;
        this.onSeasonChange(clamped);
      }
    }
  }

  scrollSeasonBy(deltaSeasons) {
    this.targetSeasonPos += deltaSeasons;
    this.seasonEaseSpeed = 2.6;
  }

  triggerReset() {
    this.resetNextFrame = true;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.step(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  _updateCameraAndPointer(dt) {
    if (this.params.autoOrbit && !this.isDragging) {
      this.orbit.targetAzimuth += dt * 0.14;
    }

    // Optional continuous automatic 4-season time drift (~44s full year)
    if (this.params.autoSeason) {
      this.targetSeasonPos += dt * 0.09;
      this.seasonEaseSpeed = 3.2;
    }

    // Smooth continuous seasonal flow (Spring 0 -> Summer 1 -> Autumn 2 -> Winter 3 -> Spring 4)
    const prevSeasonPos = this.seasonPos;
    const seasonEase = 1 - Math.exp(-dt * this.seasonEaseSpeed);
    this.seasonPos += (this.targetSeasonPos - this.seasonPos) * seasonEase;
    const seasonSpeed = Math.abs(this.seasonPos - prevSeasonPos) / Math.max(dt, 0.001);

    const cycle = ((this.seasonPos % 4) + 4) % 4;
    const idxA = Math.floor(cycle) % 4;
    const idxB = (idxA + 1) % 4;
    const frac = cycle - Math.floor(cycle);
    // Blend linear + cubic smoothstep: instant tactile wheel response with graceful poise near season peaks
    const smoothFrac = frac * 0.42 + (frac * frac * (3 - 2 * frac)) * 0.58;
    this.seasons.fill(0);
    this.seasons[idxA] = 1 - smoothFrac;
    this.seasons[idxB] = smoothFrac;

    const nearestSeason = Math.round(cycle) % 4;
    if (nearestSeason !== this.activeSeasonIndex) {
      this.activeSeasonIndex = nearestSeason;
      if (this.onSeasonChange) {
        this.onSeasonChange(nearestSeason);
      }
    }
    if (this.onSeasonProgress) {
      this.onSeasonProgress(cycle, this.seasons);
    }

    if (this.transitionTimer > 0) {
      this.transitionTimer = Math.max(0, this.transitionTimer - dt);
    }
    const transProgress = 1 - this.transitionTimer / this.transitionDuration;
    this.transitionWindPulse = this.transitionTimer > 0 ? Math.sin(transProgress * Math.PI) * 1.15 : 0;

    // Gentle wind pulse stirred by scrolling through seasonal time
    const scrollWindGoal = Math.min(1.15, seasonSpeed * 0.68);
    this.scrollWindPulse += (scrollWindGoal - this.scrollWindPulse) * (1 - Math.exp(-dt * 5.2));

    // Smooth camera orbit & zoom damping
    const orbitEase = 1 - Math.exp(-dt * 8.5);
    this.orbit.azimuth += (this.orbit.targetAzimuth - this.orbit.azimuth) * orbitEase;
    this.orbit.elevation += (this.orbit.targetElevation - this.orbit.elevation) * orbitEase;
    this.orbit.distance += (this.orbit.targetDistance - this.orbit.distance) * orbitEase;

    const breathAz = Math.sin(this.time * 0.35) * 0.006;
    const breathEl = Math.cos(this.time * 0.27) * 0.004;
    const az = this.orbit.azimuth + breathAz;
    const el = this.orbit.elevation + breathEl;
    const dist = this.orbit.distance;

    const cosEl = Math.cos(el);
    const sinEl = Math.sin(el);
    const cx = this.focusTarget[0] + Math.sin(az) * cosEl * dist;
    const cy = this.focusTarget[1] + sinEl * dist;
    const cz = this.focusTarget[2] - Math.cos(az) * cosEl * dist;

    const groundAtCam = sampleTerrainWorldY(this.terrainHeights, this.terrainMapSize, cx, cz);
    this.camPos[0] = cx;
    this.camPos[1] = Math.max(cy, groundAtCam + 0.58);
    this.camPos[2] = cz;

    const aspect = this.width / this.height;
    mat4Perspective((60 * Math.PI) / 180, aspect, 0.1, 120.0, this.projMat);
    mat4LookAt(this.camPos, this.focusTarget, [0, 1, 0], this.viewMat);

    this.vpHistory[2].set(this.vpHistory[1]);
    this.vpHistory[1].set(this.vpHistory[0]);
    mat4Multiply(this.projMat, this.viewMat, this.vpHistory[0]);
    if (this.frame === 0) {
      this.vpHistory[1].set(this.vpHistory[0]);
      this.vpHistory[2].set(this.vpHistory[0]);
    }
    mat4Invert(this.vpHistory[0], this.invVP);

    const rx = this.viewMat[0], ry = this.viewMat[4], rz = this.viewMat[8];
    const ux = this.viewMat[1], uy = this.viewMat[5], uz = this.viewMat[9];
    const fx = this.viewMat[2], fy = this.viewMat[6], fz = this.viewMat[10];
    this.glowWorld.set([
      rx, ry, rz, 0,
      ux, uy, uz, 0,
      fx, fy, fz, 0,
      this.crownLightPos[0], this.crownLightPos[1], this.crownLightPos[2], 1,
    ]);

    const hoverActive = this.pointerActive && !this.isDragging;
    const ease = 1 - Math.exp(-dt * 4.8);
    const targetX = hoverActive ? this.pointerNDC[0] : Math.sin(this.time * 0.32) * 0.45;
    const targetY = hoverActive ? this.pointerNDC[1] : 0.12 + Math.cos(this.time * 0.24) * 0.20;
    this.pointerSmooth[0] += (targetX - this.pointerSmooth[0]) * ease;
    this.pointerSmooth[1] += (targetY - this.pointerSmooth[1]) * ease;

    const rayDir = unprojectRay(this.pointerSmooth[0], this.pointerSmooth[1], this.invVP, this.camPos);

    const attractDist = Math.max(2.2, Math.min(dist * 0.82, 10.5));
    const ax = this.camPos[0] + rayDir[0] * attractDist;
    const ay = this.camPos[1] + rayDir[1] * attractDist;
    const azPos = this.camPos[2] + rayDir[2] * attractDist;
    const groundY = sampleTerrainWorldY(this.terrainHeights, this.terrainMapSize, ax, azPos);
    this.mouseAttractor[0] = ax;
    this.mouseAttractor[1] = Math.max(ay, groundY + 0.65);
    this.mouseAttractor[2] = azPos;

    let hit = false;
    let t = 0.5;
    const maxRay = dist + 20.0;
    for (let i = 0; i < 48; i++) {
      const px = this.camPos[0] + rayDir[0] * t;
      const py = this.camPos[1] + rayDir[1] * t;
      const pz = this.camPos[2] + rayDir[2] * t;
      const ty = sampleTerrainWorldY(this.terrainHeights, this.terrainMapSize, px, pz);
      if (py <= ty) {
        this.cursorLampPos[0] = px;
        this.cursorLampPos[1] = ty + 0.5;
        this.cursorLampPos[2] = pz;
        hit = true;
        break;
      }
      t += Math.max(0.22, (py - ty) * 0.58);
      if (t > maxRay) break;
    }

    const lampGoal = (hoverActive && this.params.cursorLampEnabled && hit) ? 1.0 : 0.0;
    this.cursorLampOn += (lampGoal - this.cursorLampOn) * (1 - Math.exp(-dt * 8.0));
    this.rush += (this.params.rushTarget - this.rush) * (1 - Math.exp(-dt * 4.5));
    const dayGoal = this.params.dayMode ? 1.0 : 0.0;
    this.dayAmount += (dayGoal - this.dayAmount) * (1 - Math.exp(-dt * 3.8));
  }

  _bindSkyUniforms(u) {
    const gl = this.gl;
    gl.uniform3f(u._SkyColor, 0.27, 0.40, 0.94);
    gl.uniform3f(u._SkyLightDirection, 0.42, 0.34, 0.841);
    gl.uniform1f(u._SkyAmbient, 0.06);
    gl.uniform1f(u._SkyScatterPower, 18.0);
    gl.uniform1f(u._SkyScatterBrightness, 0.32);
    if (u._DayAmount !== undefined) gl.uniform1f(u._DayAmount, this.dayAmount);
    if (u._Seasons !== undefined) gl.uniform4fv(u._Seasons, this.seasons);
  }

  step(dt) {
    const gl = this.gl;
    this.time += dt;
    this.frame += 1;
    this._updateCameraAndPointer(dt);

    const effectiveWind = this.params.windStrength + Math.max(this.transitionWindPulse, this.scrollWindPulse);
    const lightCol = blendSeasonVec3(SEASON_PALETTES.light, this.seasons, this._lightColor);
    const lampCol  = blendSeasonVec3(SEASON_PALETTES.lamp,  this.seasons, this._lampColor);
    const p0 = blendSeasonVec3(SEASON_PALETTES.p0, this.seasons, this._p0);
    const p1 = blendSeasonVec3(SEASON_PALETTES.p1, this.seasons, this._p1);
    const p2 = blendSeasonVec3(SEASON_PALETTES.p2, this.seasons, this._p2);

    // -----------------------------------------------------------------------
    // PASS 1: GPGPU Seasonal Particle Simulation (32x32)
    // -----------------------------------------------------------------------
    const writeIdx = this.posIndex;
    const prev1Idx = (this.posIndex + 2) % 3;
    const prev2Idx = (this.posIndex + 1) % 3;
    const simTarget = this.posFBOs[writeIdx];
    const pos1Tex = this.posFBOs[prev1Idx].tex;
    const pos2Tex = this.posFBOs[prev2Idx].tex;

    gl.bindFramebuffer(gl.FRAMEBUFFER, simTarget.fbo);
    gl.viewport(0, 0, 32, 32);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    const sim = this.progs.sim;
    gl.useProgram(sim.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pos1Tex); gl.uniform1i(sim.uniforms._Positions1, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pos2Tex); gl.uniform1i(sim.uniforms._Positions2, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.texHeightMap); gl.uniform1i(sim.uniforms._HeightMap, 2);

    gl.uniformMatrix4fv(sim.uniforms._TerrainWorld, false, this.terrainWorld);
    gl.uniformMatrix4fv(sim.uniforms._TerrainInverse, false, this.terrainInverse);
    gl.uniform1f(sim.uniforms._Inertia, this.params.inertia);
    gl.uniform1f(sim.uniforms._MouseAttract, this.isDragging ? this.params.mouseAttract * 0.25 : this.params.mouseAttract);
    gl.uniform1f(sim.uniforms._Frame, this.frame);
    gl.uniform1f(sim.uniforms._Reset, this.resetNextFrame ? 1.0 : 0.0);
    this.resetNextFrame = false;
    gl.uniform3fv(sim.uniforms._MouseAttractor, this.mouseAttractor);
    gl.uniform1f(sim.uniforms._CurlFrequency, this.params.curlFrequency);
    gl.uniform1f(sim.uniforms._CurlAmplitude, this.params.curlAmplitude);
    gl.uniform1f(sim.uniforms._WindStrength, effectiveWind);
    gl.uniform1f(sim.uniforms._Aging, this.params.aging);
    gl.uniform1f(sim.uniforms._DeltaTime, dt);
    gl.uniform1f(sim.uniforms._AgeDeltaTime, dt);
    gl.uniform1f(sim.uniforms._Spread, this.params.spread);
    gl.uniform3f(sim.uniforms._Offset, 0, 0.45, 0);
    gl.uniform3fv(sim.uniforms._LogoPosition, this.crownLightPos);
    gl.uniform1f(sim.uniforms._LogoRadius, 1.35);
    gl.uniform1f(sim.uniforms._Rush, this.rush);
    gl.uniform3fv(sim.uniforms._CameraPosition, this.camPos);
    gl.uniform1f(sim.uniforms._FloorDrop, 0.0);
    gl.uniform1f(sim.uniforms._FloorCarry, 0.0);
    gl.uniform1f(sim.uniforms._FloorCarryPrev, 0.0);
    gl.uniform4fv(sim.uniforms._Seasons, this.seasons);
    gl.uniform1f(sim.uniforms._DayAmount, this.dayAmount);

    gl.bindVertexArray(this.fsTriMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.fsTriMesh.count, this.fsTriMesh.indexType, 0);

    const pos0Tex = simTarget.tex;
    this.posIndex = (this.posIndex + 1) % 3;

    // -----------------------------------------------------------------------
    // PASS 2: Dynamic Seasonal Particle LightMap Splatting (1024x1024 RGBA16F)
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.particleLightFBO.fbo);
    gl.viewport(0, 0, this.particleLightRes, this.particleLightRes);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.disable(gl.DEPTH_TEST);

    const pl = this.progs.particleLight;
    gl.useProgram(pl.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pos0Tex); gl.uniform1i(pl.uniforms._Positions, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texHeightMap); gl.uniform1i(pl.uniforms._HeightMap, 1);
    gl.uniform1f(pl.uniforms._PointSize, 0.055);
    gl.uniform1f(pl.uniforms._Resolution, this.particleLightRes);
    gl.uniform1f(pl.uniforms._Brightness, 2.3 * (1.0 - this.seasons[3] * 0.45));
    gl.uniform1f(pl.uniforms._Amount, 1.0);
    gl.uniform3fv(pl.uniforms._Color0, p0);
    gl.uniform3fv(pl.uniforms._Color1, p1);
    gl.uniform3fv(pl.uniforms._Color2, p2);
    gl.uniformMatrix4fv(pl.uniforms._TerrainInverse, false, this.terrainInverse);
    gl.uniform1f(pl.uniforms._Falloff, 3.8);
    gl.uniform1f(pl.uniforms._FloorDrop, 0.0);

    gl.bindVertexArray(this.particleLightMesh.vao);
    gl.drawArrays(gl.POINTS, 0, this.particleLightMesh.count);

    // -----------------------------------------------------------------------
    // PASS 3: Main HDR Scene FBO
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 3a. 4-Season Sky (Stars + Aurora / Sun + Clouds)
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    const sky = this.progs.sky;
    gl.useProgram(sky.program);
    gl.uniformMatrix4fv(sky.uniforms._ViewProjection, false, this.vpHistory[0]);
    gl.uniform3fv(sky.uniforms._CameraPosition, this.camPos);
    gl.uniform1f(sky.uniforms._IntroFade, 1.0);
    gl.uniform1f(sky.uniforms._Time, this.time);
    this._bindSkyUniforms(sky.uniforms);
    gl.bindVertexArray(this.cubeMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.cubeMesh.count, this.cubeMesh.indexType, 0);

    // 3b. Rolling 360° Meadow / Autumn Field / Winter Snowfield
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const terr = this.progs.terrain;
    gl.useProgram(terr.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texHeightMap); gl.uniform1i(terr.uniforms._HeightMap, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texLightMap); gl.uniform1i(terr.uniforms._LightMap, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.particleLightFBO.tex); gl.uniform1i(terr.uniforms._ParticleLightMap, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.texAlbedoMap); gl.uniform1i(terr.uniforms._AlbedoMap, 3);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.texRoughnessMap); gl.uniform1i(terr.uniforms._RoughnessMap, 4);

    gl.uniformMatrix4fv(terr.uniforms._ViewProjection, false, this.vpHistory[0]);
    gl.uniformMatrix4fv(terr.uniforms._World, false, this.terrainWorld);
    gl.uniform1f(terr.uniforms._ContentScroll, 0.0);
    gl.uniform1f(terr.uniforms._OffsetY, -0.2948);
    gl.uniform1f(terr.uniforms._ContentTransitionProgress, 0.0);
    gl.uniform1f(terr.uniforms._ParticleLightMax, 2.5);
    gl.uniform3fv(terr.uniforms._LightColor, lightCol);
    gl.uniform3fv(terr.uniforms._LightPosition, this.crownLightPos);
    gl.uniform1f(terr.uniforms._LightPower, 4.0);
    gl.uniform1f(terr.uniforms._LightBrightness, 0.22);
    gl.uniform3fv(terr.uniforms._CameraPosition, this.camPos);
    gl.uniform1f(terr.uniforms._LightBakeChannel, 0.0);
    gl.uniform1f(terr.uniforms._FogDensity, this.params.fogDensity);
    gl.uniform1f(terr.uniforms._IntroProgress, 1.0);
    gl.uniform1f(terr.uniforms._MicroNormal, 0.28);
    gl.uniform3fv(terr.uniforms._MouseLightPosition, this.mouseAttractor);
    gl.uniform3fv(terr.uniforms._CursorLamp, this.cursorLampPos);
    gl.uniform1f(terr.uniforms._CursorLampOn, this.cursorLampOn);
    gl.uniform3fv(terr.uniforms._CursorLampColor, lampCol);
    gl.uniform1f(terr.uniforms._CursorLampIntensity, this.params.cursorLampIntensity);
    gl.uniform1f(terr.uniforms._CursorLampRadius, 2.4);
    gl.uniform1f(terr.uniforms._CursorLampSpecular, 0.25);
    gl.uniform1i(terr.uniforms._DebugMode, this.params.debugMode);
    this._bindSkyUniforms(terr.uniforms);

    gl.bindVertexArray(this.terrainMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.terrainMesh.count, this.terrainMesh.indexType, 0);

    // 3c. 60,000 Instanced 3D Swaying Grass Blades
    gl.disable(gl.CULL_FACE);
    const grass = this.progs.grass;
    gl.useProgram(grass.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texHeightMap); gl.uniform1i(grass.uniforms._HeightMap, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texLightMap); gl.uniform1i(grass.uniforms._LightMap, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.particleLightFBO.tex); gl.uniform1i(grass.uniforms._ParticleLightMap, 2);

    gl.uniformMatrix4fv(grass.uniforms._ViewProjection, false, this.vpHistory[0]);
    gl.uniformMatrix4fv(grass.uniforms._TerrainWorld, false, this.terrainWorld);
    gl.uniformMatrix4fv(grass.uniforms._TerrainInverse, false, this.terrainInverse);
    gl.uniform1f(grass.uniforms._Time, this.time);
    gl.uniform1f(grass.uniforms._WindStrength, effectiveWind);
    gl.uniform1f(grass.uniforms._ParticleLightMax, 2.5);
    gl.uniform3fv(grass.uniforms._LightColor, lightCol);
    gl.uniform3fv(grass.uniforms._LightPosition, this.crownLightPos);
    gl.uniform3fv(grass.uniforms._CameraPosition, this.camPos);
    gl.uniform1f(grass.uniforms._FogDensity, this.params.fogDensity);
    gl.uniform3fv(grass.uniforms._CursorLamp, this.cursorLampPos);
    gl.uniform1f(grass.uniforms._CursorLampOn, this.cursorLampOn);
    gl.uniform3fv(grass.uniforms._CursorLampColor, lampCol);
    gl.uniform1f(grass.uniforms._CursorLampIntensity, this.params.cursorLampIntensity);
    gl.uniform1f(grass.uniforms._CursorLampRadius, 2.4);
    gl.uniform1i(grass.uniforms._DebugMode, this.params.debugMode);
    gl.uniform2f(grass.uniforms._SnowmanPos, SNOWMAN_POS[0], SNOWMAN_POS[1]);
    this._bindSkyUniforms(grass.uniforms);

    gl.bindVertexArray(this.grassMesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.grassMesh.count, this.grassMesh.indexType, 0, this.grassInstanceCount);

    // 3c-2. Instanced 3D Seasonal Wildflowers (Spring blooms & Autumn cosmos/mums)
    if (this.seasons[0] > 0.005 || this.seasons[2] > 0.005) {
      gl.disable(gl.CULL_FACE);
      const flw = this.progs.flowers;
      gl.useProgram(flw.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texHeightMap); gl.uniform1i(flw.uniforms._HeightMap, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texLightMap); gl.uniform1i(flw.uniforms._LightMap, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.particleLightFBO.tex); gl.uniform1i(flw.uniforms._ParticleLightMap, 2);

      gl.uniformMatrix4fv(flw.uniforms._ViewProjection, false, this.vpHistory[0]);
      gl.uniformMatrix4fv(flw.uniforms._TerrainWorld, false, this.terrainWorld);
      gl.uniformMatrix4fv(flw.uniforms._TerrainInverse, false, this.terrainInverse);
      gl.uniform1f(flw.uniforms._Time, this.time);
      gl.uniform1f(flw.uniforms._WindStrength, effectiveWind);
      gl.uniform1f(flw.uniforms._ParticleLightMax, 2.5);
      gl.uniform3fv(flw.uniforms._LightColor, lightCol);
      gl.uniform3fv(flw.uniforms._CameraPosition, this.camPos);
      gl.uniform1f(flw.uniforms._FogDensity, this.params.fogDensity);
      gl.uniform3fv(flw.uniforms._CursorLamp, this.cursorLampPos);
      gl.uniform1f(flw.uniforms._CursorLampOn, this.cursorLampOn);
      gl.uniform3fv(flw.uniforms._CursorLampColor, lampCol);
      gl.uniform1f(flw.uniforms._CursorLampIntensity, this.params.cursorLampIntensity);
      gl.uniform1f(flw.uniforms._CursorLampRadius, 2.4);
      this._bindSkyUniforms(flw.uniforms);

      if (this.seasons[0] > 0.005) {
        gl.uniform1f(flw.uniforms._FlowerSeasonMode, 0.0);
        gl.bindVertexArray(this.springFlowerMesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, this.springFlowerMesh.count, this.springFlowerMesh.indexType, 0, this.springFlowerCount);
      }
      if (this.seasons[2] > 0.005) {
        gl.uniform1f(flw.uniforms._FlowerSeasonMode, 1.0);
        gl.bindVertexArray(this.autumnFlowerMesh.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, this.autumnFlowerMesh.count, this.autumnFlowerMesh.indexType, 0, this.autumnFlowerCount);
      }
    }

    // 3c-3. Instanced 3D Piled Fallen Autumn Leaves
    if (this.seasons[2] > 0.005) {
      gl.disable(gl.CULL_FACE);
      const leaf = this.progs.fallenLeaves;
      gl.useProgram(leaf.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texHeightMap); gl.uniform1i(leaf.uniforms._HeightMap, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texLightMap); gl.uniform1i(leaf.uniforms._LightMap, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.particleLightFBO.tex); gl.uniform1i(leaf.uniforms._ParticleLightMap, 2);

      gl.uniformMatrix4fv(leaf.uniforms._ViewProjection, false, this.vpHistory[0]);
      gl.uniformMatrix4fv(leaf.uniforms._TerrainWorld, false, this.terrainWorld);
      gl.uniformMatrix4fv(leaf.uniforms._TerrainInverse, false, this.terrainInverse);
      gl.uniform1f(leaf.uniforms._Time, this.time);
      gl.uniform1f(leaf.uniforms._WindStrength, effectiveWind);
      gl.uniform1f(leaf.uniforms._ParticleLightMax, 2.5);
      gl.uniform3fv(leaf.uniforms._LightColor, lightCol);
      gl.uniform3fv(leaf.uniforms._CameraPosition, this.camPos);
      gl.uniform1f(leaf.uniforms._FogDensity, this.params.fogDensity);
      gl.uniform3fv(leaf.uniforms._CursorLamp, this.cursorLampPos);
      gl.uniform1f(leaf.uniforms._CursorLampOn, this.cursorLampOn);
      gl.uniform3fv(leaf.uniforms._CursorLampColor, lampCol);
      gl.uniform1f(leaf.uniforms._CursorLampIntensity, this.params.cursorLampIntensity);
      gl.uniform1f(leaf.uniforms._CursorLampRadius, 2.4);
      this._bindSkyUniforms(leaf.uniforms);

      gl.bindVertexArray(this.fallenLeafMesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.fallenLeafMesh.count, this.fallenLeafMesh.indexType, 0, this.fallenLeafCount);
    }

    // 3c-4. Sculpted 3D Winter Snowman (rises smoothly ONLY after snow has fully blanketed the ground)
    if (this.seasons[3] > 0.60) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const sm = this.progs.snowman;
      gl.useProgram(sm.program);
      gl.uniformMatrix4fv(sm.uniforms._ViewProjection, false, this.vpHistory[0]);
      gl.uniformMatrix4fv(sm.uniforms._World, false, this.snowmanWorld);
      gl.uniform1f(sm.uniforms._Time, this.time);
      gl.uniform1f(sm.uniforms._WindStrength, effectiveWind);
      gl.uniform3fv(sm.uniforms._CameraPosition, this.camPos);
      gl.uniform3fv(sm.uniforms._LightPosition, this.crownLightPos);
      gl.uniform3fv(sm.uniforms._LightColor, lightCol);
      gl.uniform1f(sm.uniforms._FogDensity, this.params.fogDensity);
      gl.uniform3fv(sm.uniforms._CursorLamp, this.cursorLampPos);
      gl.uniform1f(sm.uniforms._CursorLampOn, this.cursorLampOn);
      gl.uniform3fv(sm.uniforms._CursorLampColor, lampCol);
      gl.uniform1f(sm.uniforms._CursorLampIntensity, this.params.cursorLampIntensity);
      gl.uniform1f(sm.uniforms._CursorLampRadius, 2.4);
      this._bindSkyUniforms(sm.uniforms);

      gl.bindVertexArray(this.snowmanMesh.vao);
      gl.drawElements(gl.TRIANGLES, this.snowmanMesh.count, this.snowmanMesh.indexType, 0);
    }

    // 3d. Sculpted 4-Season Morphing 3D Tree Trunk & Branches
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    const tree = this.progs.tree;
    gl.useProgram(tree.program);
    gl.uniformMatrix4fv(tree.uniforms._ViewProjection, false, this.vpHistory[0]);
    gl.uniformMatrix4fv(tree.uniforms._World, false, this.treeWorld);
    gl.uniform1f(tree.uniforms._Time, this.time);
    gl.uniform1f(tree.uniforms._WindStrength, effectiveWind);
    gl.uniform3fv(tree.uniforms._CameraPosition, this.camPos);
    gl.uniform3fv(tree.uniforms._LightPosition, this.crownLightPos);
    gl.uniform3fv(tree.uniforms._LightColor, lightCol);
    gl.uniform1f(tree.uniforms._FogDensity, this.params.fogDensity);
    this._bindSkyUniforms(tree.uniforms);

    gl.bindVertexArray(this.treeMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.treeMesh.count, this.treeMesh.indexType, 0);

    // 3d-2. 5,800 Instanced 4-Season Morphing Foliage Sprigs (Sakura / Zelkova / Maple / Snow-Dusted Christmas Fir)
    gl.disable(gl.CULL_FACE);
    const blos = this.progs.blossoms;
    gl.useProgram(blos.program);
    gl.uniformMatrix4fv(blos.uniforms._ViewProjection, false, this.vpHistory[0]);
    gl.uniformMatrix4fv(blos.uniforms._World, false, this.treeWorld);
    gl.uniform3f(blos.uniforms._CameraRight, this.viewMat[0], this.viewMat[4], this.viewMat[8]);
    gl.uniform3f(blos.uniforms._CameraUp, this.viewMat[1], this.viewMat[5], this.viewMat[9]);
    gl.uniform1f(blos.uniforms._Time, this.time);
    gl.uniform1f(blos.uniforms._WindStrength, effectiveWind);
    gl.uniform3fv(blos.uniforms._CameraPosition, this.camPos);
    gl.uniform3fv(blos.uniforms._LightPosition, this.crownLightPos);
    gl.uniform1f(blos.uniforms._FogDensity, this.params.fogDensity);
    this._bindSkyUniforms(blos.uniforms);

    gl.bindVertexArray(this.blossomMesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.blossomMesh.count, this.blossomMesh.indexType, 0, this.blossomInstanceCount);

    // 3d-3. Winter Christmas Tree Glossy Ornaments & Faceted 3D Golden Star Topper (58% -> 92% Winter)
    if (this.seasons[3] > 0.56) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const dec = this.progs.christmasDecor;
      gl.useProgram(dec.program);
      gl.uniformMatrix4fv(dec.uniforms._ViewProjection, false, this.vpHistory[0]);
      gl.uniformMatrix4fv(dec.uniforms._World, false, this.treeWorld);
      gl.uniform1f(dec.uniforms._Time, this.time);
      gl.uniform1f(dec.uniforms._WindStrength, effectiveWind);
      gl.uniform3fv(dec.uniforms._CameraPosition, this.camPos);
      gl.uniform1f(dec.uniforms._FogDensity, this.params.fogDensity);
      this._bindSkyUniforms(dec.uniforms);

      gl.bindVertexArray(this.christmasDecorMesh.vao);
      gl.drawElements(gl.TRIANGLES, this.christmasDecorMesh.count, this.christmasDecorMesh.indexType, 0);
    }

    // 3e. Camera-Facing Radial Volumetric Crown Halo (warm cozy golden candlelight aura in Winter night!)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    const xmasGlowAmt = Math.max(0, Math.min(1, (this.seasons[3] - 0.55) / 0.35));
    const haloSeasonFactor = 1.0 - this.seasons[3] * (0.72 - 1.32 * xmasGlowAmt) - this.seasons[1] * 0.35;
    const haloR = lightCol[0] * (1 - xmasGlowAmt) + 1.00 * xmasGlowAmt;
    const haloG = lightCol[1] * (1 - xmasGlowAmt) + 0.68 * xmasGlowAmt;
    const haloB = lightCol[2] * (1 - xmasGlowAmt) + 0.22 * xmasGlowAmt;

    const glow = this.progs.glow;
    gl.useProgram(glow.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texGlow); gl.uniform1i(glow.uniforms._Texture, 0);
    gl.uniformMatrix4fv(glow.uniforms._ViewProjection, false, this.vpHistory[0]);
    gl.uniformMatrix4fv(glow.uniforms._World, false, this.glowWorld);
    gl.uniform1f(glow.uniforms._AspectRatio, 1.25);
    gl.uniform1f(glow.uniforms._Scale, 5.6 + 0.8 * xmasGlowAmt);
    gl.uniform1f(glow.uniforms._Opacity, 0.055 * haloSeasonFactor * (1.0 - this.dayAmount * 0.82));
    gl.uniform1f(glow.uniforms._Additive, (0.28 + 0.22 * xmasGlowAmt) * (1.0 - this.dayAmount * 0.65));
    gl.uniform1f(glow.uniforms._RayDistance, 0.42);
    gl.uniform3f(glow.uniforms._Tint, haloR, haloG, haloB);
    gl.bindVertexArray(this.glowMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.glowMesh.count, this.glowMesh.indexType, 0);

    // 3e-2. Winter Christmas Tree 660 Warm Twinkling Candlelight Fairy Lights (55% -> 86% Winter)
    if (this.seasons[3] > 0.53) {
      const cl = this.progs.christmasLights;
      gl.useProgram(cl.program);
      gl.uniformMatrix4fv(cl.uniforms._ViewProjection, false, this.vpHistory[0]);
      gl.uniformMatrix4fv(cl.uniforms._World, false, this.treeWorld);
      gl.uniform3f(cl.uniforms._CameraRight, this.viewMat[0], this.viewMat[4], this.viewMat[8]);
      gl.uniform3f(cl.uniforms._CameraUp, this.viewMat[1], this.viewMat[5], this.viewMat[9]);
      gl.uniform1f(cl.uniforms._Time, this.time);
      gl.uniform1f(cl.uniforms._WindStrength, effectiveWind);
      gl.uniform4fv(cl.uniforms._Seasons, this.seasons);
      gl.uniform1f(cl.uniforms._DayAmount, this.dayAmount);

      gl.bindVertexArray(this.christmasLightsMesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.christmasLightsMesh.count, this.christmasLightsMesh.indexType, 0, this.christmasLightsCount);
    }

    // 3f. 4-Season Particles (continuous additive night <-> premultiplied alpha day)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    const part = this.progs.particles;
    gl.useProgram(part.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pos0Tex); gl.uniform1i(part.uniforms._Positions0, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pos1Tex); gl.uniform1i(part.uniforms._Positions1, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, pos2Tex); gl.uniform1i(part.uniforms._Positions2, 2);

    gl.uniformMatrix4fv(part.uniforms._ViewProjection0, false, this.vpHistory[0]);
    gl.uniformMatrix4fv(part.uniforms._ViewProjection1, false, this.vpHistory[1]);
    gl.uniformMatrix4fv(part.uniforms._ViewProjection2, false, this.vpHistory[2]);
    gl.uniform1f(part.uniforms._Time, this.time);
    gl.uniform1f(part.uniforms._DayAmount, this.dayAmount);
    gl.uniform4fv(part.uniforms._Seasons, this.seasons);
    gl.uniform1f(part.uniforms._IntroBrightness, 1.0);
    gl.uniform1f(part.uniforms._PointSize, this.params.pointSize);
    gl.uniform1f(part.uniforms._ScreenHeight, this.height);
    gl.uniform1f(part.uniforms._Brightness, this.params.brightness);
    gl.uniform3fv(part.uniforms._Color0, p0);
    gl.uniform3fv(part.uniforms._Color1, p1);
    gl.uniform3fv(part.uniforms._Color2, p2);
    gl.uniform1f(part.uniforms._Hardness, 0.72);

    gl.bindVertexArray(this.particleMesh.vao);
    gl.drawArrays(gl.POINTS, 0, this.particleMesh.count);

    // -----------------------------------------------------------------------
    // PASS 4: 8-Level Dual-Kawase Bloom + ACES Tonemap + Vignette + Grain
    // -----------------------------------------------------------------------
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.fsTriMesh.vao);

    const b0 = this.bloomFBOs[0];
    gl.bindFramebuffer(gl.FRAMEBUFFER, b0.fbo);
    gl.viewport(0, 0, b0.width, b0.height);
    gl.disable(gl.BLEND);

    const bf = this.progs.bloomFirst;
    gl.useProgram(bf.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.tex); gl.uniform1i(bf.uniforms._Texture, 0);
    gl.uniform2f(bf.uniforms._SourceTexelSize, 1 / this.width, 1 / this.height);
    gl.uniform1f(bf.uniforms._RotateSample, 0.0);
    gl.uniform1f(bf.uniforms._PassBoost, 0.0);
    const bloomThreshold = this.params.bloomThreshold + (0.94 - this.params.bloomThreshold) * this.dayAmount;
    const bloomStrength = this.params.bloomStrength * (1.0 - this.dayAmount * 0.50);
    gl.uniform1f(bf.uniforms._Threshold, bloomThreshold);
    gl.uniform1f(bf.uniforms._Strength, bloomStrength);
    gl.drawElements(gl.TRIANGLES, this.fsTriMesh.count, this.fsTriMesh.indexType, 0);

    const bb = this.progs.bloomBlur;
    gl.useProgram(bb.program);
    gl.uniform1i(bb.uniforms._Texture, 0);
    gl.uniform1f(bb.uniforms._RotateSample, 0.0);
    gl.uniform1f(bb.uniforms._PassBoost, 0.0);

    for (let i = 1; i < this.bloomFBOs.length; i++) {
      const src = this.bloomFBOs[i - 1];
      const dst = this.bloomFBOs[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, dst.width, dst.height);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform2f(bb.uniforms._SourceTexelSize, 1 / src.width, 1 / src.height);
      gl.drawElements(gl.TRIANGLES, this.fsTriMesh.count, this.fsTriMesh.indexType, 0);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloomFBOs.length - 1; i >= 2; i--) {
      const src = this.bloomFBOs[i];
      const dst = this.bloomFBOs[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, dst.width, dst.height);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform2f(bb.uniforms._SourceTexelSize, 1 / src.width, 1 / src.height);
      gl.drawElements(gl.TRIANGLES, this.fsTriMesh.count, this.fsTriMesh.indexType, 0);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);

    const bl = this.progs.bloomLast;
    const topBloom = this.bloomFBOs[1];
    gl.useProgram(bl.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, topBloom.tex); gl.uniform1i(bl.uniforms._Texture, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.tex); gl.uniform1i(bl.uniforms._Source, 1);
    gl.uniform2f(bl.uniforms._SourceTexelSize, 1 / topBloom.width, 1 / topBloom.height);
    gl.uniform1f(bl.uniforms._RotateSample, 0.0);
    gl.uniform1f(bl.uniforms._NoiseAmount, 0.01);
    gl.uniform1f(bl.uniforms._VignetteStrength, 3.2 - this.dayAmount * 1.9);
    gl.uniform1f(bl.uniforms._Floor, 0.0);
    gl.uniform3f(bl.uniforms._FloorColor, 0.0392, 0.0392, 0.0392);
    gl.drawElements(gl.TRIANGLES, this.fsTriMesh.count, this.fsTriMesh.indexType, 0);
  }
}
