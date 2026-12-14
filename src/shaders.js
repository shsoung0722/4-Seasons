// WebGL2 GLSL ES 3.00 shaders for the Four Seasons Meadow (Spring, Summer, Autumn, Winter x Day & Night)
// Built on the Spector.js capture 12_05_38.json multi-pass HDR architecture

const SKY_INCLUDE = /* glsl */ `
uniform vec3 _SkyColor;
uniform vec3 _SkyLightDirection;
uniform float _SkyLightPower;
uniform float _SkyLightBrightness;
uniform float _SkyAmbient;
uniform float _SkyScatterPower;
uniform float _SkyScatterBrightness;
uniform float _DayAmount;
uniform vec4 _Seasons; // x=spring, y=summer, z=autumn, w=winter (sum = 1)

float getSkyBrightness(vec3 n) {
  float nDotL = max(0., dot(n, _SkyLightDirection));
  float b = smoothstep(.9995, .9997, nDotL) * 2.2;
  b += pow(nDotL, _SkyScatterPower) * _SkyScatterBrightness;
  b += (dot(n, _SkyLightDirection) * .5 + .5) * _SkyAmbient + .075;
  return b;
}

vec3 getNightSky(vec3 n) {
  float nDotL = max(0., dot(n, _SkyLightDirection));
  float horizon = pow(1.0 - clamp(abs(n.y), 0.0, 1.0), 3.2);
  float xmasWarm = smoothstep(0.54, 0.90, _Seasons.w);

  // Season-tuned nocturnal sky tint & horizon glow
  vec3 winterSkyTint = mix(vec3(0.16, 0.28, 0.62), vec3(0.11, 0.17, 0.42), xmasWarm);
  vec3 skyTint =
    vec3(0.27, 0.40, 0.94) * _Seasons.x + // Spring: indigo-lavender
    vec3(0.14, 0.46, 0.78) * _Seasons.y + // Summer: lush sapphire-teal
    vec3(0.32, 0.28, 0.66) * _Seasons.z + // Autumn: deep plum-indigo
    winterSkyTint * _Seasons.w;           // Winter: cozy Christmas Eve velvet midnight

  // Horizon warms into a gentle hearth-amber Christmas mist as lights come alive
  vec3 winterHorizon = mix(vec3(0.18, 0.26, 0.42), vec3(0.36, 0.22, 0.14), xmasWarm);
  vec3 horizonBlush =
    vec3(0.24, 0.13, 0.28) * _Seasons.x + // Spring violet-rose
    vec3(0.08, 0.22, 0.28) * _Seasons.y + // Summer humid teal mist
    vec3(0.34, 0.16, 0.12) * _Seasons.z + // Autumn warm ember dusk
    winterHorizon * _Seasons.w;           // Winter: cozy candlelight-kissed midnight horizon

  vec3 moonCol =
    vec3(1.15, 1.08, 1.25) * _Seasons.x + // Spring pale lavender moon
    vec3(1.18, 1.22, 1.15) * _Seasons.y + // Summer bright silver-cream moon
    vec3(1.38, 1.04, 0.68) * _Seasons.z + // Autumn golden harvest moon
    vec3(1.24, 1.18, 1.06) * _Seasons.w;  // Winter warm ivory-gold Christmas Eve moon

  float moonDisc = smoothstep(.9995, .9997, nDotL);
  vec3 baseSky = skyTint * getSkyBrightness(n) + horizonBlush * horizon * 0.62;
  return mix(baseSky, moonCol * 1.45, moonDisc);
}

vec3 getDaySky(vec3 n) {
  float elev = clamp(n.y, 0.0, 1.0);
  float nDotL = max(0.0, dot(n, normalize(_SkyLightDirection)));

  vec3 zenithCol =
    vec3(0.055, 0.24, 0.76) * _Seasons.x + // Spring clear cerulean
    vec3(0.025, 0.19, 0.80) * _Seasons.y + // Summer deep vivid azure
    vec3(0.09,  0.22, 0.60) * _Seasons.z + // Autumn crisp cobalt-dusk
    vec3(0.14,  0.29, 0.60) * _Seasons.w;  // Winter clear crisp blue

  vec3 midSkyCol =
    vec3(0.18, 0.50, 0.96) * _Seasons.x + // Spring fresh sky blue
    vec3(0.14, 0.52, 0.98) * _Seasons.y + // Summer bright azure
    vec3(0.34, 0.48, 0.78) * _Seasons.z + // Autumn soft sky
    vec3(0.42, 0.56, 0.80) * _Seasons.w;  // Winter bright afternoon blue

  vec3 horizonCol =
    vec3(0.64, 0.80, 0.96) * _Seasons.x + // Spring bright pastel mist
    vec3(0.66, 0.86, 0.98) * _Seasons.y + // Summer crisp bright horizon
    vec3(0.92, 0.72, 0.56) * _Seasons.z + // Autumn golden-apricot glow
    vec3(0.88, 0.85, 0.84) * _Seasons.w;  // Winter softly sunlit warm-cream horizon

  vec3 warmBlush =
    vec3(0.95, 0.84, 0.86) * _Seasons.x +
    vec3(0.92, 0.96, 1.00) * _Seasons.y +
    vec3(1.05, 0.66, 0.42) * _Seasons.z +
    vec3(1.02, 0.92, 0.86) * _Seasons.w;

  vec3 sunTint =
    vec3(1.00, 0.93, 0.78) * _Seasons.x +
    vec3(1.04, 0.96, 0.74) * _Seasons.y +
    vec3(1.12, 0.78, 0.48) * _Seasons.z +
    vec3(1.04, 0.98, 0.90) * _Seasons.w;

  vec3 sky = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.28, elev));
  sky = mix(sky, zenithCol, smoothstep(0.22, 0.88, elev));

  float horizonBand = pow(1.0 - clamp(abs(n.y), 0.0, 1.0), 4.0);
  sky = mix(sky, warmBlush, horizonBand * (0.18 + 0.28 * pow(nDotL, 2.0)));

  float sunHaloWide = pow(nDotL, 8.0) * (0.26 + 0.16 * _Seasons.z + 0.08 * _Seasons.w);
  float sunHaloTight = pow(nDotL, 80.0) * 0.88;
  float sunDisc = smoothstep(0.9989, 0.9995, nDotL);
  sky += sunTint * (sunHaloWide + sunHaloTight);
  sky = mix(sky, sunTint * 2.45, sunDisc);
  return sky;
}

vec3 getSky(vec3 n) {
  if (_DayAmount <= 0.001) return getNightSky(n);
  if (_DayAmount >= 0.999) return getDaySky(n);
  return mix(getNightSky(n), getDaySky(n), _DayAmount);
}
`;

// ---------------------------------------------------------------------------
// Program 11: GPGPU Particle Simulation (32x32 ping-pong float textures)
// ---------------------------------------------------------------------------
export const PARTICLE_SIM_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;
out vec2 vUV;
void main(void) {
  vUV = aUV0;
  gl_Position = vec4(aPos, 1.0);
}
`;

export const PARTICLE_SIM_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform sampler2D _Positions1;
uniform sampler2D _Positions2;
uniform sampler2D _HeightMap;
uniform mat4 _TerrainWorld;
uniform mat4 _TerrainInverse;

uniform float _Inertia;
uniform float _MouseAttract;
uniform float _Frame;
uniform float _Reset;
uniform vec3 _MouseAttractor;
uniform float _CurlFrequency;
uniform float _CurlAmplitude;
uniform float _WindStrength;
uniform float _Aging;
uniform float _DeltaTime;
uniform float _AgeDeltaTime;
uniform float _Spread;
uniform vec3 _Offset;
uniform vec3 _LogoPosition;
uniform float _LogoRadius;
uniform float _Rush;
uniform vec3 _CameraPosition;
uniform float _FloorDrop;
uniform float _FloorCarry;
uniform float _FloorCarryPrev;
uniform vec4 _Seasons;
uniform float _DayAmount;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 hash32(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}

vec3 mod289(vec3 x) { return x - floor(x / 289.0) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x / 289.0) * 289.0; }
vec4 permute(vec4 x) { return mod289((x * 34.0 + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - r * 0.85373472095314; }

vec4 snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  vec3 i  = floor(v + dot(v, vec3(C.y)));
  vec3 x0 = v - i + dot(i, vec3(C.x));
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.x;
  vec3 x2 = x0 - i2 + C.y;
  vec3 x3 = x0 - 0.5;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
                         + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                         + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  vec4 j = p - 49.0 * floor(p / 49.0);
  vec4 x_ = floor(j / 7.0);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = (x_ * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 y = (y_ * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 g0 = vec3(a0.xy, h.x);
  vec3 g1 = vec3(a0.zw, h.y);
  vec3 g2 = vec3(a1.xy, h.z);
  vec3 g3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(g0, g0), dot(g1, g1), dot(g2, g2), dot(g3, g3)));
  g0 *= norm.x; g1 *= norm.y; g2 *= norm.z; g3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  vec4 m2 = m * m;
  vec4 m3 = m2 * m;
  vec4 m4 = m2 * m2;
  vec3 grad =
    -6.0 * m3.x * x0 * dot(x0, g0) + m4.x * g0 +
    -6.0 * m3.y * x1 * dot(x1, g1) + m4.y * g1 +
    -6.0 * m3.z * x2 * dot(x2, g2) + m4.z * g2 +
    -6.0 * m3.w * x3 * dot(x3, g3) + m4.w * g3;
  vec4 px = vec4(dot(x0, g0), dot(x1, g1), dot(x2, g2), dot(x3, g3));
  return 42.0 * vec4(grad, dot(m4, px));
}

float getTerrainHeight(vec3 p) {
  vec4 pMap = _TerrainInverse * vec4(p, 1.);
  pMap.y = textureLod(_HeightMap, pMap.xz * .5 + .5, 0.).w + _FloorDrop;
  pMap = _TerrainWorld * pMap;
  return pMap.y;
}

vec3 curl(vec3 p) {
  vec3 n0 = snoise(p).xyz;
  vec3 n1 = snoise(p + vec3(15.3, 13.1, 17.4)).xyz;
  return cross(n0, n1);
}

vec3 sphereRandom(vec2 seed) {
  vec3 h = hash32(seed);
  float y = h.y * 2. - 1.;
  float r = sqrt(h.z);
  float phi = h.x * 6.28318530718;
  return vec3(sqrt(1. - y * y) * vec2(sin(phi), cos(phi)), y) * r;
}

vec4 reset() {
  vec2 seed = gl_FragCoord.xy + vec2(fract(_Frame * 0.0173) * 19.1, fract(_Frame * 0.0117) * 37.3);
  float pick = hash12(gl_FragCoord.xy + 7.13);
  float snowPick = hash12(seed + 13.7);
  vec3 pos;
  // Smoothly blend sky-dome snowfall spawning proportionally with winter weight (zero threshold pop)
  if (snowPick < _Seasons.w * 0.94) {
    vec3 h3 = hash32(seed);
    float ang = h3.x * 6.2831853;
    float rad = sqrt(h3.y) * (_Spread * 1.25);
    pos = vec3(cos(ang) * rad, 3.2 + h3.z * 6.5, sin(ang) * rad);
  } else if (pick < 0.55) {
    vec3 sr = sphereRandom(seed);
    sr.y *= 0.62;
    pos = _LogoPosition + vec3(0.0, 0.55, 0.0) + sr * 3.1;
  } else {
    pos = _Offset + sphereRandom(seed) * _Spread;
  }
  pos.y = max(pos.y, getTerrainHeight(pos) + 0.15);
  return vec4(pos, 0.);
}

void main(void) {
  vec4 data = texture(_Positions1, vUV);
  vec3 pos = data.xyz;
  float age = data.w;

  vec3 pos1 = texture(_Positions2, vUV).xyz;
  vec3 vel = pos - pos1;
  if (dot(vel, vel) > 0.14) vel *= 0.;

  if (data.w > 1. || _Reset > 0.5) {
    data = reset();
  } else {
    float carry = (_TerrainWorld * vec4(0., _FloorCarry, 0., 0.)).y;
    float carryPrev = (_TerrainWorld * vec4(0., _FloorCarryPrev, 0., 0.)).y;
    float ride = 1. - smoothstep(.1, .6, pos.y - (getTerrainHeight(pos) - carry));
    vel.y -= carryPrev * ride;
    pos.y += carry * ride;

    vec2 h = hash22(gl_FragCoord.xy);
    vec3 v = _MouseAttractor - pos;
    // Winter snow responds more delicately to cursor so it stays serene and snowfall-like
    float attractScale = mix(1.0, 0.42, _Seasons.w);
    vec3 impulse = v * _MouseAttract * attractScale * (h.x + .5) * (1. - _Rush);
    impulse += curl(pos * _CurlFrequency) * _CurlAmplitude * (0.65 + _WindStrength * 0.55) * (h.y + .5);

    // Season-aware breeze & vertical drift (gentle buoyancy for summer night fireflies, steady snow fall in winter)
    float summerFirefly = _Seasons.y * (1.0 - _DayAmount) * step(0.5, h.x);
    float vertDrift =
      -0.18 * _Seasons.x +
      mix(-0.14, 0.18, summerFirefly) * _Seasons.y +
      -0.28 * _Seasons.z +
      -0.88 * _Seasons.w;
    impulse += vec3(-0.55 * _WindStrength, vertDrift, -0.15 * _WindStrength) * (0.6 + h.x * 0.8) * (1. - _Rush);
    vel = mix(impulse * _DeltaTime, vel, _Inertia);

    vec3 logoDelta = pos - (_LogoPosition + vec3(0.0, 0.4, 0.0));
    float ld = length(logoDelta);
    if (ld > 0.0001) {
      vel += smoothstep(_LogoRadius * 1.9, _LogoRadius * 0.7, ld) * (logoDelta / ld) * (.045 * (1.0 - _Seasons.w * 0.7));
    }

    if (_Rush > 0.001) {
      vec3 axis = _CameraPosition - _LogoPosition;
      axis /= (length(axis) + 0.001);
      vec3 fromCenter = pos - _LogoPosition;
      fromCenter /= (length(fromCenter) + 0.001);
      vec3 h3 = hash32(gl_FragCoord.xy + 31.7) * 2. - 1.;
      vec3 randDir = h3 / (length(h3) + 0.001);
      vec3 rushDir = axis * (0.85 + h.y * 1.35) + fromCenter * 0.55 + randDir * 0.85;
      rushDir /= (length(rushDir) + 0.001);
      vel += rushDir * _Rush * (h.x * 1.3 + 0.25) * _DeltaTime * 28.;
    }

    pos += vel;

    if (_Rush > 0.5) {
      vec3 fromPivot = pos - _Offset;
      float dOut = length(fromPivot);
      float maxDist = _Spread * 4.;
      if (dOut > maxDist) {
        pos = _Offset + fromPivot * (maxDist / dOut);
      }
    }

    age += _Aging * _AgeDeltaTime * (1. - _Rush);
    float terrainY = getTerrainHeight(pos);
    // In winter, snowflakes gently melt/respawn proportionally to winter snow presence
    if (pos.y <= terrainY + 0.08 && _Seasons.w > 0.01) {
      age += _DeltaTime * 1.8 * _Seasons.w;
    }
    pos.y = max(pos.y, terrainY + 0.05);
    data = vec4(pos, age);
  }

  fragColor = data;
  if (_Frame <= 3.) {
    fragColor = reset();
    fragColor.w = hash12(gl_FragCoord.xy);
  }
}
`;

// ---------------------------------------------------------------------------
// Program 10: 4-Season Night Sky (Moon, Stars, Winter Aurora) <-> Day Sky (Sun, Clouds)
// ---------------------------------------------------------------------------
export const SKY_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
out vec3 vNormal;
uniform mat4 _ViewProjection;
uniform vec3 _CameraPosition;
void main(void) {
  vec3 p = _CameraPosition + aPos;
  gl_Position = _ViewProjection * vec4(p, 1.);
  vNormal = aPos;
}
`;

export const SKY_FRAG = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) out vec4 fragcolor;
in vec3 vNormal;
uniform float _IntroFade;
uniform float _Time;
${SKY_INCLUDE}

float hash31(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float cloudFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.04 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

void main(void) {
  vec3 n = normalize(vNormal);
  vec3 col = getSky(n);

  // Nighttime twinkling stars (extra crisp and abundant in winter night)
  float nightVis = 1.0 - smoothstep(0.05, 0.55, _DayAmount);
  if (nightVis > 0.01 && n.y > 0.04) {
    vec3 cell = floor(n * 190.0);
    float rnd = hash31(cell);
    float starThresh = mix(0.992, 0.986, _Seasons.w + _Seasons.y * 0.4);
    if (rnd > starThresh) {
      vec3 f = fract(n * 190.0) - 0.5;
      float d = length(f);
      float twinkle = 0.62 + 0.38 * sin(_Time * (1.5 + rnd * 5.0) + rnd * 40.0);
      float star = smoothstep(0.24, 0.02, d) * smoothstep(0.04, 0.28, n.y) * twinkle;
      vec3 starTint = mix(vec3(0.94, 0.96, 1.0), vec3(1.0, 0.88, 0.72), fract(rnd * 97.3));
      col += starTint * star * (0.44 + 0.30 * _Seasons.w) * nightVis;
    }

    // Whisper-soft high-altitude winter shimmer (kept subtle so Christmas Eve stays warm & cozy)
    if (_Seasons.w > 0.01 && n.y > 0.14) {
      vec2 ap = n.xz / (n.y + 0.32);
      float wave = sin(ap.x * 2.1 + _Time * 0.22 + noise2(ap * 1.4 + _Time * 0.08) * 3.0);
      float ribbon = exp(-pow(ap.y * 0.9 - wave * 0.35 - 0.55, 2.0) * 3.8);
      float shimmer = 0.55 + 0.45 * noise2(vec2(ap.x * 3.5 + _Time * 0.15, n.y * 4.0));
      float elevMask = smoothstep(0.14, 0.34, n.y) * smoothstep(0.85, 0.40, n.y);
      vec3 auroraCol = mix(vec3(0.18, 0.52, 0.62), vec3(0.36, 0.44, 0.84), smoothstep(0.22, 0.58, n.y));
      col += auroraCol * ribbon * shimmer * elevMask * 0.10 * _Seasons.w * nightVis;
    }
  }

  // Season-styled drifting daytime clouds
  float dayVis = smoothstep(0.2, 0.95, _DayAmount);
  if (dayVis > 0.01 && n.y > 0.02) {
    vec2 skyPlane = n.xz / (n.y + 0.24);
    vec2 windShift = vec2(_Time * 0.012, _Time * 0.005);
    float c1 = cloudFbm(skyPlane * 0.85 + windShift);
    float c2 = cloudFbm(skyPlane * 1.7 - windShift * 0.6 + vec2(4.2, 9.1));
    float density = smoothstep(0.50 - 0.06 * _Seasons.w, 0.84 - 0.04 * _Seasons.y, c1 * 0.72 + c2 * 0.35);
    float horizFade = smoothstep(0.02, 0.22, n.y);
    float sunFacing = pow(max(0.0, dot(n, normalize(_SkyLightDirection))), 3.0);

    vec3 cloudShadow =
      vec3(0.62, 0.72, 0.86) * _Seasons.x +
      vec3(0.56, 0.70, 0.88) * _Seasons.y +
      vec3(0.64, 0.54, 0.60) * _Seasons.z +
      vec3(0.68, 0.75, 0.84) * _Seasons.w;

    vec3 cloudBright =
      vec3(1.02, 0.99, 0.97) * _Seasons.x +
      vec3(1.06, 1.04, 1.00) * _Seasons.y +
      vec3(1.08, 0.88, 0.72) * _Seasons.z +
      vec3(0.98, 1.00, 1.04) * _Seasons.w;

    cloudBright += vec3(0.22, 0.16, 0.10) * sunFacing;
    vec3 cloudCol = mix(cloudShadow, cloudBright, smoothstep(0.38, 0.82, c2 + sunFacing * 0.25));
    col = mix(col, cloudCol, density * horizFade * (0.72 + 0.10 * _Seasons.y) * dayVis);
  }

  fragcolor = vec4(col * _IntroFade, 1.);
}
`;

// ---------------------------------------------------------------------------
// Program 7: Rolling 4-Season Meadow / Autumn Field / Snowy Winter Hills
// ---------------------------------------------------------------------------
export const TERRAIN_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;

out vec2 vUV;
out vec3 vNormal;
out vec3 vWorld;

uniform sampler2D _HeightMap;
uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _ContentScroll;
uniform float _OffsetY;
uniform float _ContentTransitionProgress;

void main(void) {
  vUV = aUV0;
  vUV.y += floor(_ContentScroll * 512.) / 512.;

  vec4 normalHeight = texture(_HeightMap, vUV);
  float h = normalHeight.w;
  vec3 n = normalize(normalHeight.xyz);

  vec3 p = vec3(aPos.x, h, aPos.z);
  p.z -= mod(_ContentScroll, 1. / 512.) * 2.;
  p.y += _OffsetY * _ContentTransitionProgress;

  vec4 world = _World * vec4(p, 1.);
  gl_Position = _ViewProjection * world;

  vNormal = n;
  vWorld = world.xyz;
}
`;

export const TERRAIN_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec2 vUV;
in vec3 vNormal;
in vec3 vWorld;

uniform sampler2D _LightMap;
uniform sampler2D _ParticleLightMap;
uniform float _ParticleLightMax;
uniform sampler2D _HeightMap;
uniform sampler2D _AlbedoMap;
uniform sampler2D _RoughnessMap;
uniform vec3 _LightColor;
uniform vec3 _LightPosition;
uniform float _LightRadius;
uniform float _LightPower;
uniform float _LightBrightness;
uniform vec3 _CameraPosition;
uniform float _LightBakeChannel;
uniform float _FogDensity;
uniform float _IntroProgress;
uniform float _MicroNormal;
uniform float _ContentTransitionProgress;
uniform vec3 _MouseLightPosition;

uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec3 _CursorLampColor;
uniform float _CursorLampIntensity;
uniform float _CursorLampRadius;
uniform float _CursorLampSpecular;

uniform int _DebugMode;

${SKY_INCLUDE}

vec3 cursorLamp(vec3 p, vec3 n, vec3 albedo, float roughness) {
  if (_CursorLampOn < 0.001) return vec3(0.);
  vec3 L = _CursorLamp - p;
  float dist = length(L);
  vec3 l = L / max(dist, 1e-4);
  float rr = _CursorLampRadius * _CursorLampRadius;
  float att = _CursorLampIntensity / pow(1. + dist * dist / rr, 2.);
  float diff = max(dot(n, l), 0.);
  vec3 v = normalize(_CameraPosition - p);
  vec3 hv = normalize(l + v);
  roughness = clamp(roughness, 0., 1.);
  float shin = mix(64., 6., roughness);
  float spec = pow(max(dot(n, hv), 0.), shin) * (1. - .75 * roughness) * _CursorLampSpecular;
  return (albedo * diff + spec) * _CursorLampColor * _CursorLampColor * att * _CursorLampOn;
}

vec3 reflection(vec3 p, vec3 n, float roughness) {
  vec3 v = normalize(p - _CameraPosition);
  vec3 r = normalize(reflect(v, n));
  vec3 lightPos = mix(_LightPosition, _MouseLightPosition, _ContentTransitionProgress);
  vec3 l = normalize(lightPos - p);
  float dist = max(distance(p, lightPos), 1.2);
  vec3 c = _LightColor * _LightColor;
  roughness = clamp(roughness, 0., 1.);
  float lp = max(1., _LightPower * roughness);
  float rDotL = max(0., dot(r, l));
  float b = pow(rDotL, lp) * _LightBrightness * lp / (dist * dist);
  return c * b;
}

void main(void) {
  vec2 texUV = vUV * 6.;
  vec3 baseAlbedo = texture(_AlbedoMap, texUV).rgb;
  float roughness = texture(_RoughnessMap, texUV).r;

  // Season-specific ground albedos (Night / Day pair per season)
  vec3 springNight = baseAlbedo;
  vec3 springDay   = baseAlbedo * vec3(1.18, 1.55, 0.88) + vec3(0.03, 0.06, 0.015);

  vec3 summerNight = baseAlbedo * vec3(0.76, 1.28, 0.78);
  vec3 summerDay   = baseAlbedo * vec3(0.86, 1.65, 0.70) + vec3(0.015, 0.055, 0.01);

  vec3 autumnNight = baseAlbedo * vec3(1.52, 0.98, 0.56) + vec3(0.025, 0.015, 0.005);
  vec3 autumnDay   = baseAlbedo * vec3(1.95, 1.32, 0.58) + vec3(0.07, 0.045, 0.012);

  // Organic spreading snow-blanket coverage: blankets the meadow fully by ~55% winter BEFORE snowman & decor emerge
  float snowDriftNoise = clamp(
    0.5 + 0.30 * sin(vWorld.x * 0.42 + vWorld.z * 0.36) * cos(vWorld.x * 0.23 - vWorld.z * 0.48)
        + 0.20 * (baseAlbedo.g * 2.0 - 0.5),
    0.0, 1.0
  );
  float snowCover = smoothstep(snowDriftNoise * 0.26, snowDriftNoise * 0.26 + 0.34, _Seasons.w);

  // Powdery sparkling snow blanket in Winter
  float snowGrain = baseAlbedo.g * 0.35 + 0.65;
  vec3 winterNight = vec3(0.58, 0.68, 0.86) * snowGrain;
  vec3 winterDay   = vec3(0.82, 0.88, 0.96) * (0.85 + 0.15 * snowGrain);

  float nonWinterSum = max(_Seasons.x + _Seasons.y + _Seasons.z, 0.0001);
  vec3 nonWinterNight = (springNight * _Seasons.x + summerNight * _Seasons.y + autumnNight * _Seasons.z) / nonWinterSum;
  vec3 nonWinterDay   = (springDay   * _Seasons.x + summerDay   * _Seasons.y + autumnDay   * _Seasons.z) / nonWinterSum;
  vec3 albedoNight = mix(nonWinterNight, winterNight, snowCover);
  vec3 albedoDay   = mix(nonWinterDay,   winterDay,   snowCover);
  vec3 albedo = mix(albedoNight, albedoDay, _DayAmount);

  // Richer autumn fallen-leaf ground carpet under canopy & hollows (covered organically by snowCover)
  float treeDist = length(vWorld.xz - _LightPosition.xz);
  float petalRing = exp(-treeDist * treeDist / 26.0);
  if (_Seasons.z > 0.01) {
    float leafPatch = smoothstep(0.28, 0.78, 0.5 + 0.5 * sin(vWorld.x * 0.85 + sin(vWorld.z * 0.65) * 1.4) * cos(vWorld.z * 0.78));
    float carpetMask = clamp((petalRing * 0.82 + leafPatch * 0.38) * smoothstep(0.05, 0.85, _Seasons.z) * (1.0 - snowCover), 0.0, 0.88);
    vec3 carpetCol = mix(vec3(0.46, 0.14, 0.06), vec3(0.76, 0.36, 0.09), baseAlbedo.r * 1.6);
    carpetCol = mix(carpetCol * 0.68, carpetCol * 1.05, _DayAmount);
    albedo = mix(albedo, carpetCol, carpetMask * 0.62);
  }

  // Fallen seasonal leaves/petals resting on the ground around the tree (buried under winter snow)
  vec2 cell = floor(vWorld.xz * 7.5);
  vec2 f = fract(vWorld.xz * 7.5) - 0.5;
  float h1 = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  float h2 = fract(sin(dot(cell, vec2(269.5, 183.3))) * 43758.5453);
  vec2 offset = (vec2(h1, h2) - 0.5) * 0.65;
  float pd = length(f - offset);
  float litterPresence = 1.0 - snowCover;
  float litterDensity = 0.68 - petalRing * (0.42 + 0.16 * _Seasons.z);
  float petalMask = step(litterDensity, h1) * smoothstep(0.14, 0.05, pd) * litterPresence;

  vec3 fallenCol =
    mix(vec3(0.95, 0.54, 0.74), vec3(1.00, 0.88, 0.93), h2) * _Seasons.x + // Spring pink petals
    mix(vec3(0.18, 0.52, 0.22), vec3(0.45, 0.72, 0.28), h2) * _Seasons.y + // Summer green leaves
    mix(vec3(0.86, 0.20, 0.12), vec3(0.98, 0.62, 0.14), h2) * _Seasons.z;  // Autumn maple carpet
  albedo = mix(albedo, fallenCol, petalMask * (0.84 * _Seasons.x + 0.55 * _Seasons.y + 0.92 * _Seasons.z));

  vec3 n = texture(_HeightMap, vUV).xyz;
  // Soften micro-normal in winter so snowdrifts feel pillowy and smooth
  n += texture(_HeightMap, vUV * 8.).xyz * (_MicroNormal * mix(1.0, 0.28, snowCover));
  n = normalize(n);

  vec3 bakeChannels = min(texture(_LightMap, vUV).xyz, vec3(1.));
  float nightScale = 1.0 - _DayAmount;
  vec3 sunDir = normalize(_SkyLightDirection);

  // --- Night lighting ---
  float bakeSkySq = bakeChannels.r * bakeChannels.r * mix(1., .5, _ContentTransitionProgress);
  float christmasLightGlow = smoothstep(0.54, 0.90, _Seasons.w);
  vec3 winterNightAmbient = mix(vec3(0.28, 0.42, 0.68), vec3(0.18, 0.24, 0.42), christmasLightGlow);
  vec3 nightSkyAmbient =
    (_SkyColor * 0.95 + vec3(0.05, 0.10, 0.06)) * _Seasons.x +
    (_SkyColor * 0.85 + vec3(0.03, 0.12, 0.07)) * _Seasons.y +
    (_SkyColor * 0.85 + vec3(0.10, 0.06, 0.04)) * _Seasons.z +
    winterNightAmbient * _Seasons.w;
  vec3 nightBake = bakeSkySq * nightSkyAmbient;
  // Tree glow illuminates ground; in Winter, warm golden Christmas candlelight pools generously across the snowy knoll!
  float xmasPoolClose = exp(-treeDist * treeDist / 14.0);
  float xmasPoolWide  = exp(-treeDist * treeDist / 58.0);
  vec3 winterGroundGlow = mix(_LightColor * _LightColor * 0.20, vec3(1.22, 0.72, 0.22) * 1.05, christmasLightGlow);
  vec3 seasonalTreeBake = mix(_LightColor * _LightColor, winterGroundGlow, _Seasons.w);
  nightBake += mix(bakeChannels.y, bakeChannels.z, _LightBakeChannel) * seasonalTreeBake * (1. - _ContentTransitionProgress);
  // Broad warm candlelight radiance across the snow surrounding the gifts & snowman
  nightBake += vec3(1.26, 0.74, 0.22) * (xmasPoolClose * 0.74 + xmasPoolWide * 0.30) * christmasLightGlow * _Seasons.w * (1. - _ContentTransitionProgress);

  // --- Day sunlight + sky fill + canopy dappled shade ---
  float sunDiff = max(dot(n, sunDir), 0.0);
  // Evergreen Christmas tree still casts a rich cozy shadow on the winter snowfield
  float shadeDepth = mix(0.46, 0.56, _Seasons.w);
  float canopyShade = mix(1.0, shadeDepth, smoothstep(0.15, 0.85, bakeChannels.y));
  vec3 daySunTint =
    vec3(1.18, 1.08, 0.92) * _Seasons.x +
    vec3(1.24, 1.15, 0.92) * _Seasons.y +
    vec3(1.26, 0.96, 0.68) * _Seasons.z +
    vec3(1.14, 1.08, 1.00) * _Seasons.w;
  vec3 daySkyTint =
    vec3(0.26, 0.40, 0.56) * _Seasons.x +
    vec3(0.24, 0.42, 0.62) * _Seasons.y +
    vec3(0.32, 0.36, 0.50) * _Seasons.z +
    vec3(0.34, 0.42, 0.58) * _Seasons.w;
  vec3 daySun = daySunTint * (0.28 + 0.92 * sunDiff) * canopyShade;
  vec3 daySkyAmbient = daySkyTint * (0.45 + 0.55 * max(n.y, 0.0));
  vec3 dayDappleTint = (_LightColor * _LightColor) * 0.28 * bakeChannels.y * (1.0 - _Seasons.w);
  vec3 dayLight = daySun + daySkyAmbient + dayDappleTint;

  vec3 lightBake = mix(nightBake, dayLight, _DayAmount);
  vec3 c = lightBake;

  vec3 particleLight = texture(_ParticleLightMap, vUV).rgb;
  float particlePeak = max(particleLight.r, max(particleLight.g, particleLight.b));
  particleLight /= pow(1. + pow(particlePeak / _ParticleLightMax, 3.), 1. / 3.);
  c += particleLight * (1. - _ContentTransitionProgress) * mix(1.0, 0.14, _DayAmount);

  c *= albedo;
  c += fallenCol * petalMask * (0.09 + petalRing * 0.22) * nightScale * (1.0 - _Seasons.y * 0.6);

  // Subtle crystalline snow sparkle glints across the Winter snowfield (kissed gold near the Christmas tree!)
  if (snowCover > 0.02) {
    vec2 spCell = floor(vWorld.xz * 26.0);
    float spRand = fract(sin(dot(spCell, vec2(127.1, 311.7))) * 43758.5453);
    vec3 viewDirSpark = normalize(_CameraPosition - vWorld);
    float glintPhase = fract(spRand * 19.3 + dot(viewDirSpark.xz, vec2(4.1, 5.7)));
    float sparkle = step(0.978, spRand) * smoothstep(0.82, 1.0, sin(glintPhase * 6.28318));
    vec3 sparkCol = mix(vec3(0.88, 0.94, 1.04), vec3(1.14, 0.86, 0.48), xmasPoolWide * christmasLightGlow * nightScale);
    c += sparkCol * sparkle * snowCover * mix(0.55, 0.95, _DayAmount);
  }

  c += reflection(vWorld, n, roughness) * 0.45 * nightScale;
  c += cursorLamp(vWorld, n, albedo, roughness) * mix(1.0, 0.30, _DayAmount);

  float dist = distance(vWorld, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(1.0, 0.48, _DayAmount), 1.);
  vec3 viewDir = normalize(vWorld - _CameraPosition);
  c = mix(c, getSky(viewDir), fog);
  c *= _IntroProgress;

  if (_DebugMode == 1) c = lightBake;
  else if (_DebugMode == 2) c = n * .5 + .5;
  else if (_DebugMode == 3) c = texture(_ParticleLightMap, vUV).rgb;
  else if (_DebugMode == 4) c = reflection(vWorld, n, roughness) + cursorLamp(vWorld, n, albedo, roughness);

  fragcolor = vec4(c, 1.);
}
`;

// ---------------------------------------------------------------------------
// Instanced 3D Swaying Grass Blades (60k blades: lush Summer -> golden Autumn -> snow-buried Winter)
// ---------------------------------------------------------------------------
export const GRASS_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec4 aInstancePos;
in vec4 aInstanceMeta;

out vec3 vWorld;
out vec3 vNormal;
out vec2 vTerrainUV;
out float vHeightFrac;
out float vHueShift;
out float vPetalFlag;

uniform sampler2D _HeightMap;
uniform mat4 _ViewProjection;
uniform mat4 _TerrainWorld;
uniform mat4 _TerrainInverse;
uniform float _Time;
uniform float _WindStrength;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec4 _Seasons;
uniform vec2 _SnowmanPos;

void main(void) {
  vec2 baseXZ = aInstancePos.xy;
  vec4 localT = _TerrainInverse * vec4(baseXZ.x, 0.0, baseXZ.y, 1.0);
  vec2 uv = clamp(localT.xz * 0.5 + 0.5, 0.002, 0.998);
  vec4 nh = textureLod(_HeightMap, uv, 0.0);
  float groundY = (_TerrainWorld * vec4(localT.x, nh.w, localT.z, 1.0)).y;

  float t = aPos.y;
  float phase = aInstanceMeta.z;

  // Season blade growth: tallest lush summer meadow -> graceful autumn reeds -> snow-buried early in winter
  float winterSurvivor = step(0.87, fract(phase * 13.37 + aInstanceMeta.y * 7.13)) * 0.48;
  // In Autumn, gently compress grass beneath the canopy & foreground leaf-drift pockets so piled maple leaves stand out richly
  float leafDriftClear = mix(0.42, 1.0, smoothstep(1.1, 5.4, length(baseXZ)));
  float autumnBladeScale = 1.06 * mix(1.0, leafDriftClear, smoothstep(0.15, 0.85, _Seasons.z));
  float nonWinterSumG = max(_Seasons.x + _Seasons.y + _Seasons.z, 0.0001);
  float nonWinterScale = (1.00 * _Seasons.x + 1.18 * _Seasons.y + autumnBladeScale * _Seasons.z) / nonWinterSumG;
  float snowBurial = smoothstep(0.06, 0.56, _Seasons.w);
  float seasonScale = mix(nonWinterScale, winterSurvivor, snowBurial);

  // Gently tuck grass blades beneath the winter snowman & Christmas gift-box ring before they rise
  float distSnowman = length(baseXZ - _SnowmanPos);
  float snowmanClear = mix(1.0, smoothstep(0.45, 0.95, distSnowman), smoothstep(0.40, 0.64, _Seasons.w));
  float giftRingClear = mix(1.0, smoothstep(1.85, 2.55, length(baseXZ)), smoothstep(0.42, 0.62, _Seasons.w));
  seasonScale *= snowmanClear * giftRingClear;

  // Cull snow-buried blades off-screen cleanly for extra winter GPU speed
  if (seasonScale < 0.04) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  float bladeH = aInstancePos.z * seasonScale;
  float yaw = aInstancePos.w;
  float lean = aInstanceMeta.x;

  float gust1 = sin(_Time * (1.35 + _WindStrength * 0.55) + baseXZ.x * 0.42 + baseXZ.y * 0.28 + phase);
  float gust2 = cos(_Time * (2.2 + _WindStrength * 0.8) - baseXZ.x * 0.85 + baseXZ.y * 0.65);
  float flutter = (gust1 * 0.65 + gust2 * 0.35) * (0.14 + _WindStrength * 0.22);

  vec2 cursorDelta = baseXZ - _CursorLamp.xz;
  float cDist = length(cursorDelta);
  vec2 cursorPush = vec2(0.0);
  if (cDist > 0.001 && _CursorLampOn > 0.01) {
    float pushStrength = smoothstep(2.0, 0.25, cDist) * 0.22 * _CursorLampOn;
    cursorPush = (cursorDelta / cDist) * pushStrength;
  }

  float bend = t * t;
  float cosY = cos(yaw);
  float sinY = sin(yaw);

  float localX = aPos.x * (0.6 + 0.4 * bladeH);
  float localY = t * bladeH - bend * abs(flutter) * 0.14 * bladeH;
  float localZ = bend * lean * bladeH;

  vec3 rotPos = vec3(
    localX * cosY - localZ * sinY,
    localY,
    localX * sinY + localZ * cosY
  );

  rotPos.x += (flutter + 0.08 * _WindStrength) * bend * bladeH + cursorPush.x * bend;
  rotPos.z += (flutter * 0.45) * bend * bladeH + cursorPush.y * bend;

  vec3 worldPos = vec3(baseXZ.x, groundY - 0.03, baseXZ.y) + rotPos;
  gl_Position = _ViewProjection * vec4(worldPos, 1.0);

  vec3 bladeN = normalize(vec3(-sinY, 0.75 + t * 0.6, cosY));
  vNormal = normalize(mix(normalize(nh.xyz), bladeN, 0.45));
  vWorld = worldPos;
  vTerrainUV = uv;
  vHeightFrac = t;
  vHueShift = aInstanceMeta.y;
  vPetalFlag = aInstanceMeta.w;
}
`;

export const GRASS_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec3 vWorld;
in vec3 vNormal;
in vec2 vTerrainUV;
in float vHeightFrac;
in float vHueShift;
in float vPetalFlag;

uniform sampler2D _LightMap;
uniform sampler2D _ParticleLightMap;
uniform float _ParticleLightMax;
uniform vec3 _LightColor;
uniform vec3 _LightPosition;
uniform vec3 _CameraPosition;
uniform float _FogDensity;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec3 _CursorLampColor;
uniform float _CursorLampIntensity;
uniform float _CursorLampRadius;
uniform int _DebugMode;

${SKY_INCLUDE}

void main(void) {
  // Seasonal grass palettes (Night / Day pairs)
  vec3 sprNRoot = vec3(0.04, 0.13, 0.06);
  vec3 sprNTip  = mix(vec3(0.18, 0.48, 0.20), vec3(0.30, 0.56, 0.24), vHueShift);
  vec3 sprDRoot = vec3(0.045, 0.14, 0.035);
  vec3 sprDTip  = mix(vec3(0.18, 0.44, 0.095), vec3(0.34, 0.56, 0.13), vHueShift);

  vec3 sumNRoot = vec3(0.025, 0.11, 0.045);
  vec3 sumNTip  = mix(vec3(0.12, 0.46, 0.16), vec3(0.24, 0.58, 0.18), vHueShift);
  vec3 sumDRoot = vec3(0.025, 0.13, 0.03);
  vec3 sumDTip  = mix(vec3(0.11, 0.42, 0.08), vec3(0.26, 0.56, 0.11), vHueShift);

  vec3 autNRoot = vec3(0.12, 0.075, 0.03);
  vec3 autNTip  = mix(vec3(0.46, 0.30, 0.11), vec3(0.62, 0.42, 0.14), vHueShift);
  vec3 autDRoot = vec3(0.14, 0.09, 0.035);
  vec3 autDTip  = mix(vec3(0.48, 0.34, 0.10), vec3(0.66, 0.46, 0.14), vHueShift);

  // Sparse frosted winter stems with icy white tips poking through snow
  vec3 winNRoot = vec3(0.28, 0.32, 0.40);
  vec3 winNTip  = mix(vec3(0.55, 0.62, 0.74), vec3(0.76, 0.84, 0.94), vHueShift);
  vec3 winDRoot = vec3(0.34, 0.32, 0.30);
  vec3 winDTip  = mix(vec3(0.68, 0.72, 0.78), vec3(0.88, 0.92, 0.96), vHueShift);

  vec3 nightRoot = sprNRoot * _Seasons.x + sumNRoot * _Seasons.y + autNRoot * _Seasons.z + winNRoot * _Seasons.w;
  vec3 nightTip  = sprNTip  * _Seasons.x + sumNTip  * _Seasons.y + autNTip  * _Seasons.z + winNTip  * _Seasons.w;
  vec3 dayRoot   = sprDRoot * _Seasons.x + sumDRoot * _Seasons.y + autDRoot * _Seasons.z + winDRoot * _Seasons.w;
  vec3 dayTip    = sprDTip  * _Seasons.x + sumDTip  * _Seasons.y + autDTip  * _Seasons.z + winDTip  * _Seasons.w;

  vec3 rootCol = mix(nightRoot, dayRoot, _DayAmount);
  vec3 tipCol  = mix(nightTip,  dayTip,  _DayAmount);
  vec3 albedo  = mix(rootCol, tipCol, smoothstep(0.0, 1.0, vHeightFrac));

  // Occasional fallen sakura petal (spring) or crimson maple leaf (autumn) nestled in the grass
  if (vPetalFlag > 0.5 && (_Seasons.x + _Seasons.z) > 0.05) {
    vec3 springTip = mix(vec3(1.0, 0.56, 0.76), vec3(1.0, 0.88, 0.94), vHueShift);
    vec3 autumnTip = mix(vec3(0.92, 0.22, 0.12), vec3(1.0, 0.60, 0.14), vHueShift);
    vec3 accent = (springTip * _Seasons.x + autumnTip * _Seasons.z) / max(_Seasons.x + _Seasons.z, 0.001);
    albedo = mix(albedo, accent, smoothstep(0.45, 0.9, vHeightFrac) * (_Seasons.x + _Seasons.z));
  }

  vec3 bake = min(texture(_LightMap, vTerrainUV).xyz, vec3(1.0));
  float rootAO = mix(0.28, 1.0, smoothstep(0.0, 0.78, vHeightFrac));
  vec3 viewDir = normalize(vWorld - _CameraPosition);
  vec3 sunDir = normalize(_SkyLightDirection);

  // --- Night lighting ---
  float bakeSkySq = bake.r * bake.r;
  vec3 nightSky = bakeSkySq * (_SkyColor * 0.76 + vec3(0.08, 0.18, 0.11) * (1.0 - _Seasons.w) + vec3(0.14, 0.22, 0.36) * _Seasons.w);
  float moonBacklit = pow(max(0.0, dot(viewDir, sunDir)), 3.0) * vHeightFrac * 0.22;
  nightSky += (_SkyColor * 0.75 + vec3(0.18, 0.30, 0.20)) * moonBacklit;
  vec3 nightTree = bake.y * _LightColor * _LightColor * (0.85 + 0.65 * vHeightFrac) * mix(1.0, 0.25, _Seasons.w);
  vec3 nightTotal = nightSky + nightTree;

  // --- Day sunlight + translucent grass glow ---
  float shadeDepth = mix(0.44, 0.82, _Seasons.w);
  float canopyShade = mix(1.0, shadeDepth, smoothstep(0.15, 0.85, bake.y));
  float sunWrap = max(dot(vNormal, sunDir) * 0.55 + 0.45, 0.0);
  float sunTranslucency = pow(max(0.0, dot(viewDir, sunDir)), 3.5) * vHeightFrac * canopyShade;
  vec3 daySunTint =
    vec3(1.18, 1.06, 0.86) * _Seasons.x +
    vec3(1.24, 1.14, 0.88) * _Seasons.y +
    vec3(1.26, 0.94, 0.64) * _Seasons.z +
    vec3(1.04, 1.08, 1.14) * _Seasons.w;
  vec3 daySun = daySunTint * (0.35 + 0.85 * sunWrap) * canopyShade;
  vec3 daySkyFill = vec3(0.24, 0.38, 0.54) * (0.45 + 0.55 * vHeightFrac);
  vec3 sssTint =
    vec3(0.65, 0.82, 0.28) * (_Seasons.x + _Seasons.y) +
    vec3(0.88, 0.56, 0.18) * _Seasons.z +
    vec3(0.75, 0.85, 0.98) * _Seasons.w;
  vec3 daySSS = sssTint * sunTranslucency * 0.55;
  vec3 dayFilter = (_LightColor * _LightColor) * 0.22 * bake.y * (1.0 - _Seasons.w);
  vec3 dayTotal = daySun + daySkyFill + daySSS + dayFilter;

  vec3 particleLight = texture(_ParticleLightMap, vTerrainUV).rgb;
  float peak = max(particleLight.r, max(particleLight.g, particleLight.b));
  particleLight /= pow(1.0 + pow(peak / _ParticleLightMax, 3.0), 1.0 / 3.0);

  vec3 lighting = mix(nightTotal, dayTotal, _DayAmount) + particleLight * mix(1.15, 0.14, _DayAmount);
  vec3 col = lighting * albedo * rootAO;

  if (_CursorLampOn > 0.001) {
    vec3 L = _CursorLamp - vWorld;
    float d = length(L);
    float rr = _CursorLampRadius * _CursorLampRadius;
    float att = _CursorLampIntensity / pow(1.0 + d * d / rr, 2.0);
    float wrap = max(dot(vNormal, L / max(d, 1e-4)) * 0.5 + 0.5, 0.0);
    vec3 lampCol = mix(_CursorLampColor * _CursorLampColor, vec3(1.0, 0.94, 0.82), _DayAmount);
    col += albedo * lampCol * att * wrap * _CursorLampOn * (0.45 + 0.75 * vHeightFrac) * mix(1.0, 0.30, _DayAmount);
  }

  float dist = distance(vWorld, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(1.0, 0.48, _DayAmount), 1.0);
  col = mix(col, getSky(viewDir), fog);

  if (_DebugMode == 1) col = mix(nightTotal, dayTotal, _DayAmount);
  else if (_DebugMode == 2) col = vNormal * 0.5 + 0.5;
  else if (_DebugMode == 3) col = particleLight;
  else if (_DebugMode == 4) col = vec3(mix(moonBacklit, sunTranslucency, _DayAmount));

  fragcolor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Grounded 3D Tree Trunk & Branches — True 4-Season Continuous 3D Morphing
// ---------------------------------------------------------------------------
export const TREE_VERT = /* glsl */ `#version 300 es
in vec3 aPos0;
in vec3 aPos1;
in vec3 aPos2;
in vec3 aPos3;
in vec3 aNorm0;
in vec3 aNorm1;
in vec3 aNorm2;
in vec3 aNorm3;
in vec4 aColor;

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _Time;
uniform float _WindStrength;
uniform vec4 _Seasons;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec4 vColor;

void main(void) {
  vec3 basePos =
    aPos0 * _Seasons.x +
    aPos1 * _Seasons.y +
    aPos2 * _Seasons.z +
    aPos3 * _Seasons.w;
  vec3 baseNorm = normalize(
    aNorm0 * _Seasons.x +
    aNorm1 * _Seasons.y +
    aNorm2 * _Seasons.z +
    aNorm3 * _Seasons.w
  );

  vec3 local = basePos;
  vLocalPos = basePos;
  float hFactor = smoothstep(0.4, 4.8, local.y);
  float swayPhase = _Time * (1.15 + _WindStrength * 0.4) + local.x * 0.9 + local.z * 0.7;
  float sway = sin(swayPhase) * 0.055 * (0.45 + _WindStrength * 0.85) * hFactor;

  local.x += sway;
  local.z += sway * 0.45;

  vec4 world = _World * vec4(local, 1.0);
  vWorldPos = world.xyz;
  vNormal = normalize((_World * vec4(baseNorm, 0.0)).xyz);
  vColor = aColor;
  gl_Position = _ViewProjection * world;
}
`;

export const TREE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec4 vColor;

uniform vec3 _CameraPosition;
uniform vec3 _LightPosition;
uniform vec3 _LightColor;
uniform float _FogDensity;

layout(location = 0) out vec4 fragColor;

${SKY_INCLUDE}

// Lightweight procedural 3D cherry-bark ridges + horizontal lenticels (zero texture cost)
float barkHeight(vec3 p) {
  float theta = atan(p.z, p.x);
  // Deep gnarled vertical fissures spiraling gently up the trunk
  float furrow1 = sin(theta * 14.0 + p.y * 2.2 + sin(p.y * 4.5 + p.x * 5.0) * 1.4);
  float furrow2 = cos(theta * 27.0 - p.y * 3.8 + sin(p.z * 7.0) * 1.1);
  // Subtle horizontal cherry-bark lenticel bands
  float lenticel = smoothstep(0.55, 0.95, sin(p.y * 28.0 + sin(theta * 6.0) * 1.5)) * 0.35;
  return furrow1 * 0.45 + furrow2 * 0.25 + lenticel;
}

void main(void) {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(_CameraPosition - vWorldPos);
  vec3 Lsun = normalize(_SkyLightDirection);
  vec3 Lcrown = normalize(_LightPosition - vWorldPos);

  // Finite-difference procedural bark bump normal in local trunk space
  float h0 = barkHeight(vLocalPos);
  float eps = 0.014;
  vec3 barkGrad = vec3(
    barkHeight(vLocalPos + vec3(eps, 0.0, 0.0)) - h0,
    barkHeight(vLocalPos + vec3(0.0, eps, 0.0)) - h0,
    barkHeight(vLocalPos + vec3(0.0, 0.0, eps)) - h0
  ) / eps;
  // Project gradient onto surface tangent plane so normal stays clean
  barkGrad -= N * dot(barkGrad, N);
  vec3 Nbump = normalize(N - barkGrad * 0.065);

  float creviceAO = 0.68 + 0.32 * smoothstep(-0.7, 0.65, h0);
  // Subtle cherry-bark horizontal pale lenticel flecks
  float lenticelFlecks = smoothstep(0.72, 0.96, sin(vLocalPos.y * 32.0 + sin(vLocalPos.x * 9.0 + vLocalPos.z * 9.0) * 1.8));

  float sunDiff = max(dot(Nbump, Lsun), 0.0);
  float rim = pow(1.0 - max(dot(Nbump, V), 0.0), 3.0);
  float crownDist = length(_LightPosition - vWorldPos);
  float crownAtt = 1.0 / (1.0 + crownDist * crownDist * 0.28);
  float crownWrap = max(dot(Nbump, Lcrown) * 0.5 + 0.5, 0.0);
  float upLight = max(Nbump.y * 0.5 + 0.5, 0.0);

  // Base woody bark + subtle mossy tint near roots in Spring/Summer
  vec3 barkTint = vColor.rgb * creviceAO + vec3(0.055, 0.038, 0.032) * lenticelFlecks;
  float rootMoss = smoothstep(0.62, -0.05, vLocalPos.y) * smoothstep(-0.1, 0.65, Nbump.y) * (_Seasons.x * 0.55 + _Seasons.y * 0.90);
  barkTint = mix(barkTint, vec3(0.09, 0.22, 0.08), rootMoss * 0.65);

  // Night bark lighting (warm holiday bounce inside the Christmas tree!)
  float christmasGlow = smoothstep(0.55, 0.88, _Seasons.w);
  vec3 barkNightBase = barkTint * 0.68;
  vec3 nightBark = barkNightBase * (_SkyColor * 0.18 + vec3(0.04, 0.03, 0.05))
    + barkNightBase * _SkyColor * (sunDiff * 0.46 + rim * 0.50)
    + barkNightBase * _LightColor * _LightColor * (crownWrap * crownAtt * 0.94 + upLight * 0.22) * (1.0 - _Seasons.w * 0.55)
    + barkNightBase * vec3(1.15, 0.72, 0.28) * christmasGlow * 0.65;

  // Day bark lighting
  vec3 barkDayBase = barkTint * vec3(0.98, 0.84, 0.74);
  float upperShade = mix(0.55, 0.72, smoothstep(2.2, 0.0, crownDist));
  vec3 dayBark = barkDayBase * (
    vec3(1.18, 1.06, 0.92) * (sunDiff * 0.92 * upperShade)
    + vec3(0.28, 0.38, 0.52) * (0.40 + 0.36 * upLight)
    + (_LightColor * _LightColor) * 0.30 * crownAtt * (1.0 - _Seasons.w)
  );

  vec3 col = mix(nightBark, dayBark, _DayAmount);

  // Winter snow piling naturally on upward-facing bark surfaces & roots
  if (_Seasons.w > 0.01) {
    float snowNoise = 0.5 + 0.5 * sin(vWorldPos.x * 7.5 + vWorldPos.z * 6.3) * cos(vWorldPos.y * 5.2);
    float snowMask = smoothstep(0.24, 0.68, Nbump.y + (snowNoise - 0.5) * 0.24) * smoothstep(0.08, 0.60, _Seasons.w);
    float frostRim = smoothstep(0.35, 0.85, h0) * rim * 0.28 * _Seasons.w;
    vec3 snowNight = vec3(0.56, 0.72, 0.98) * (0.42 + 0.45 * sunDiff + 0.40 * rim);
    vec3 snowDay   = vec3(0.95, 0.98, 1.03) * (0.58 + 0.52 * sunDiff) + vec3(0.16, 0.24, 0.38) * (1.0 - sunDiff);
    col = mix(col, mix(snowNight, snowDay, _DayAmount), clamp(snowMask * 0.88 + frostRim, 0.0, 1.0));
  }

  float dist = distance(vWorldPos, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(0.65, 0.32, _DayAmount), 1.0);
  vec3 viewDir = normalize(vWorldPos - _CameraPosition);
  col = mix(col, getSky(viewDir), fog);

  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Instanced 5,800 Seasonal Canopy Sprigs — Continuous 4-Season 3D Morphing
// Sakura -> Lush Zelkova Leaves -> Tiered Maple -> Snow-Dusted Christmas Fir Pine!
// ---------------------------------------------------------------------------
export const BLOSSOM_VERT = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aInstPosSize0;
in vec4 aInstPosSize1;
in vec4 aInstPosSize2;
in vec4 aInstPosSize3;
in vec4 aInstColorRot;

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform vec3 _CameraRight;
uniform vec3 _CameraUp;
uniform float _Time;
uniform float _WindStrength;
uniform vec4 _Seasons;

out vec2 vUV;
out vec3 vBaseSeedColor;
out float vSeed;
out vec3 vWorldPos;
out float vUpBias;
out float vLocalY;

void main(void) {
  vec4 ps =
    aInstPosSize0 * _Seasons.x +
    aInstPosSize1 * _Seasons.y +
    aInstPosSize2 * _Seasons.z +
    aInstPosSize3 * _Seasons.w;

  vec3 local = ps.xyz;
  float seed = aInstColorRot.w;

  // Fine-tuned card sizing per season (compact leaves in Summer/Autumn, full evergreen pine boughs in Winter)
  float seasonSize = 1.0 * _Seasons.x + 0.90 * _Seasons.y + 0.92 * _Seasons.z + 1.18 * _Seasons.w;
  float size = ps.w * seasonSize;

  float hFactor = smoothstep(0.4, 4.8, local.y);
  float swayPhase = _Time * (1.15 + _WindStrength * 0.4) + local.x * 0.9 + local.z * 0.7;
  float sway = sin(swayPhase) * 0.055 * (0.45 + _WindStrength * 0.85) * hFactor;
  float flutter = sin(_Time * (2.6 + fract(seed) * 1.5) + seed * 23.0) * 0.032 * (0.45 + _WindStrength * 0.65) * (1.0 - _Seasons.w * 0.55);

  local.x += sway + flutter;
  local.y += cos(_Time * 2.1 + seed * 17.0) * 0.018 * (1.0 - _Seasons.w * 0.5);
  local.z += sway * 0.45 - flutter * 0.5;

  vec3 centerWorld = (_World * vec4(local, 1.0)).xyz;

  // Keep winter pine bough fans oriented slightly more upright/draped so snow sits naturally on top
  float spinBase = mix(seed * 6.28318, (seed - 0.5) * 1.35, _Seasons.w);
  float ang = spinBase + sin(_Time * 1.5 + seed * 11.0) * 0.14 * (0.5 + _WindStrength * 0.5) * (1.0 - _Seasons.w * 0.6);
  float cs = cos(ang), sn = sin(ang);
  vec2 rc = vec2(aCorner.x * cs - aCorner.y * sn, aCorner.x * sn + aCorner.y * cs) * size;

  vec3 worldPos = centerWorld + _CameraRight * rc.x + _CameraUp * rc.y;
  gl_Position = _ViewProjection * vec4(worldPos, 1.0);

  vUV = aCorner;
  vBaseSeedColor = aInstColorRot.rgb;
  vSeed = seed;
  vWorldPos = worldPos;
  // Unrotated screen-up coordinate so winter snow settles naturally along the top of every evergreen bough
  vUpBias = (aCorner.x * sn + aCorner.y * cs);
  vLocalY = local.y;
}
`;

export const BLOSSOM_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUV;
in vec3 vBaseSeedColor;
in float vSeed;
in vec3 vWorldPos;
in float vUpBias;
in float vLocalY;

uniform vec3 _CameraPosition;
uniform vec3 _LightPosition;
uniform float _FogDensity;

layout(location = 0) out vec4 fragColor;

${SKY_INCLUDE}

// Spring: 5-petal sakura flower
float sakuraFlower(vec2 p, float radius) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float petals = 0.74 + 0.26 * cos(5.0 * a) - 0.08 * pow(max(0.0, cos(5.0 * a)), 6.0);
  return smoothstep(radius * petals, radius * petals * 0.72, r);
}

// Summer: crisp miniature pointed broadleaf oval leaf
float summerLeaf(vec2 p, float angle, float radius) {
  float cs = cos(angle), sn = sin(angle);
  vec2 q = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  float taper = mix(0.62, 1.04, smoothstep(-radius, radius * 0.35, q.y));
  float d = length(vec2(q.x * 1.72 / max(taper, 0.28), q.y));
  return smoothstep(radius, radius * 0.68, d);
}

// Autumn: crisp miniature 5-pointed maple leaf with per-leaf rotation
float mapleLeaf(vec2 p, float angle, float radius) {
  float cs = cos(angle), sn = sin(angle);
  vec2 q = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  float r = length(q);
  float a = atan(q.y, q.x);
  float star = 0.48 + 0.52 * pow(0.5 + 0.5 * cos(5.0 * a - 1.57), 1.55);
  return smoothstep(radius * star, radius * star * 0.66, r);
}

// Winter: feathery radiating evergreen pine/fir needle bough spray
float pineSprig(vec2 p, float angle, float radius) {
  float cs = cos(angle), sn = sin(angle);
  vec2 q = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  float r = length(q);
  float a = atan(q.y, q.x);
  // Crisp serrated evergreen fir needle silhouette
  float needles = 0.62 + 0.38 * pow(0.5 + 0.5 * cos(11.0 * a), 1.65);
  float stretch = length(vec2(q.x * 1.18, q.y * 0.92));
  return smoothstep(radius * needles, radius * needles * 0.62, stretch);
}

void main(void) {
  vec2 p0 = vUV - vec2( 0.00,  0.22);
  vec2 p1 = vUV - vec2(-0.32, -0.22);
  vec2 p2 = vUV - vec2( 0.34, -0.18);

  // Spring: 3-flower x 5-petal sakura cluster
  float springA = 0.0;
  if (_Seasons.x > 0.005) {
    springA = max(sakuraFlower(p0, 0.52), max(sakuraFlower(p1, 0.48), sakuraFlower(p2, 0.46)));
  }

  // Summer & Autumn: 8-leaf miniature twig cluster
  float summerA = 0.0;
  float autumnA = 0.0;
  float sumBestK = 0.0;
  float autBestK = 0.0;
  float sumSecond = 0.0;
  float autSecond = 0.0;
  float leafVein = 0.0;
  float leafRadial = 0.5;

  if (_Seasons.y + _Seasons.z > 0.005) {
    const vec2 leafOffsets[8] = vec2[8](
      vec2( 0.00,  0.48), vec2(-0.44,  0.26), vec2( 0.46,  0.22), vec2(-0.18,  0.04),
      vec2( 0.22, -0.04), vec2(-0.50, -0.26), vec2( 0.44, -0.32), vec2( 0.02, -0.46)
    );
    const float leafAngles[8] = float[8](
       0.12, -0.82,  0.86, -0.34, 0.42, -1.12,  1.05, -0.15
    );
    const float leafRadii[8] = float[8](
      0.24, 0.23, 0.22, 0.25, 0.24, 0.22, 0.23, 0.25
    );

    vec2 bestLP = vec2(0.0);
    float bestAng = 0.0;
    float bestRad = 0.24;

    for (int k = 0; k < 8; k++) {
      float fk = float(k);
      vec2 jitter = vec2(sin(vSeed * 31.7 + fk * 2.13), cos(vSeed * 47.3 + fk * 3.41)) * 0.06;
      vec2 lp = vUV - (leafOffsets[k] + jitter);
      float ang = leafAngles[k] + (vSeed - 0.5) * 0.55;
      float rad = leafRadii[k];

      if (_Seasons.y > 0.005) {
        float sm = summerLeaf(lp, ang, rad);
        if (sm > summerA) {
          sumSecond = summerA;
          summerA = sm;
          sumBestK = fk;
          if (_Seasons.y >= _Seasons.z) {
            bestLP = lp; bestAng = ang; bestRad = rad;
          }
        } else if (sm > sumSecond) {
          sumSecond = sm;
        }
      }

      if (_Seasons.z > 0.005) {
        float am = mapleLeaf(lp, ang, rad + 0.03);
        if (am > autumnA) {
          autSecond = autumnA;
          autumnA = am;
          autBestK = fk;
          if (_Seasons.z > _Seasons.y) {
            bestLP = lp; bestAng = ang; bestRad = rad + 0.03;
          }
        } else if (am > autSecond) {
          autSecond = am;
        }
      }
    }

    float csV = cos(bestAng), snV = sin(bestAng);
    vec2 qV = vec2(bestLP.x * csV - bestLP.y * snV, bestLP.x * snV + bestLP.y * csV);
    leafVein = smoothstep(0.026, 0.004, abs(qV.x)) * smoothstep(bestRad * 0.85, 0.0, length(qV));
    leafRadial = smoothstep(0.04, bestRad, length(bestLP));
  }

  // Winter: 4-tuft lush evergreen fir needle bough fan
  float winterA = 0.0;
  float pineEdge = 0.0;
  if (_Seasons.w > 0.005) {
    float n0 = pineSprig(vUV - vec2( 0.00,  0.22),  0.10 + vSeed, 0.56);
    float n1 = pineSprig(vUV - vec2(-0.32, -0.14), -0.65 + vSeed, 0.52);
    float n2 = pineSprig(vUV - vec2( 0.34, -0.12),  0.72 + vSeed, 0.52);
    float n3 = pineSprig(vUV - vec2( 0.02, -0.32), -0.15 + vSeed, 0.48);
    winterA = max(max(n0, n1), max(n2, n3));
    pineEdge = smoothstep(0.15, 0.85, length(vUV));
  }

  float alpha = springA * _Seasons.x + summerA * _Seasons.y + autumnA * _Seasons.z + winterA * _Seasons.w;
  if (alpha < 0.22) discard;

  float c0 = smoothstep(0.16, 0.02, length(p0));
  float c1 = smoothstep(0.14, 0.02, length(p1));
  float c2 = smoothstep(0.14, 0.02, length(p2));
  float centerMask = clamp(c0 + c1 + c2, 0.0, 1.0);
  float stamenMask = clamp(
    smoothstep(0.075, 0.015, length(p0)) +
    smoothstep(0.068, 0.015, length(p1)) +
    smoothstep(0.065, 0.015, length(p2)),
    0.0, 1.0
  );
  float radialEdge = smoothstep(0.10, 0.48, min(length(p0), min(length(p1), length(p2))));

  vec3 toCrown = vWorldPos - _LightPosition;
  float crownDist = length(toCrown);
  vec3 fromCenter = toCrown / max(crownDist, 0.001);
  vec3 Lsun = normalize(_SkyLightDirection);
  vec3 viewDir = normalize(vWorldPos - _CameraPosition);

  float crownAO = mix(0.56, 1.08, smoothstep(0.55, 2.65, crownDist));
  float sunSide = dot(fromCenter, Lsun) * 0.5 + 0.5;
  float topGrad = smoothstep(-0.8, 0.85, fromCenter.y);
  float backlit = pow(max(0.0, dot(viewDir, Lsun)), 3.2) * (0.4 + 0.6 * topGrad);

  float sumLeafVar = fract(vSeed * 13.7 + sumBestK * 0.381966);
  float autLeafVar = fract(vSeed * 17.3 + autBestK * 0.618034);
  float sumEdgeAO = mix(0.78, 1.02, smoothstep(0.22, 0.72, summerA)) * mix(1.0, 0.84, smoothstep(0.25, 0.85, sumSecond));
  float autEdgeAO = mix(0.78, 1.02, smoothstep(0.22, 0.72, autumnA)) * mix(1.0, 0.84, smoothstep(0.25, 0.85, autSecond));

  // --- Spring sakura palette ---
  vec3 sprTipTint = mix(vBaseSeedColor, vec3(1.0, 0.95, 0.98), radialEdge * 0.35);
  vec3 sprN = mix(sprTipTint * vec3(0.84, 0.54, 0.72), sprTipTint * vec3(1.14, 1.07, 1.12), 0.32 + 0.46 * sunSide + 0.22 * topGrad);
  sprN = mix(sprN, vec3(0.82, 0.24, 0.46), centerMask * 0.56);
  sprN = mix(sprN, vec3(1.08, 0.82, 0.52), stamenMask * 0.62);
  sprN *= (0.58 + 0.38 * topGrad + 0.16 * sunSide) * crownAO;

  vec3 sprD = mix(sprTipTint * vec3(0.74, 0.44, 0.62), mix(sprTipTint, vec3(1.0, 0.97, 0.99), 0.36), 0.24 + 0.52 * sunSide + 0.24 * topGrad);
  sprD = mix(sprD, vec3(0.84, 0.22, 0.44), centerMask * 0.62);
  sprD = mix(sprD, vec3(1.02, 0.78, 0.40), stamenMask * 0.58);
  sprD = sprD * (0.54 + 0.48 * sunSide + 0.26 * topGrad) * crownAO * vec3(1.04, 0.99, 0.98)
       + vec3(1.0, 0.82, 0.90) * backlit * 0.28;

  // --- Summer lush emerald / lime miniature Zelkova broadleaf spray ---
  vec3 sumDeep   = vec3(0.04, 0.22, 0.085);
  vec3 sumMid    = vec3(0.14, 0.48, 0.15);
  vec3 sumBright = vec3(0.42, 0.74, 0.20);
  vec3 sumBase   = mix(sumDeep, mix(sumMid, sumBright, sumLeafVar), 0.20 + 0.45 * topGrad + 0.35 * sunSide);
  sumBase *= mix(0.80, 1.18, sumLeafVar) * sumEdgeAO;
  sumBase += vec3(0.12, 0.22, 0.05) * leafVein;
  vec3 sumN = sumBase * (0.32 + 0.38 * topGrad + 0.32 * sunSide) * crownAO + vec3(0.08, 0.24, 0.12) * sunSide * 0.45;
  vec3 sumD = sumBase * (0.44 + 0.56 * sunSide + 0.28 * topGrad) * crownAO * vec3(1.06, 1.02, 0.88)
            + vec3(0.62, 0.88, 0.22) * backlit * 0.42;

  // --- Autumn blazing crimson / scarlet / amber / gold miniature maple spray ---
  vec3 autCrimson = vec3(0.76, 0.08, 0.07);
  vec3 autOrange  = vec3(0.96, 0.33, 0.07);
  vec3 autGold    = vec3(1.00, 0.68, 0.13);
  vec3 autBase    = autLeafVar < 0.52
    ? mix(autCrimson, autOrange, autLeafVar / 0.52)
    : mix(autOrange, autGold, (autLeafVar - 0.52) / 0.48);
  autBase = mix(autBase * vec3(1.08, 1.05, 0.88), autBase * vec3(0.92, 0.56, 0.44), leafRadial * 0.42);
  autBase *= mix(0.82, 1.16, fract(autLeafVar * 2.7)) * autEdgeAO;
  autBase += vec3(0.24, 0.14, 0.03) * leafVein;
  vec3 autN = autBase * (0.42 + 0.44 * topGrad + 0.24 * sunSide) * crownAO;
  vec3 autD = autBase * (0.48 + 0.54 * sunSide + 0.24 * topGrad) * crownAO * vec3(1.08, 0.96, 0.86)
            + vec3(1.05, 0.48, 0.14) * backlit * 0.45;

  // --- Winter evergreen Christmas fir needles: rich velvety deep pine green + warm golden bounce ---
  vec3 pineDeep   = vec3(0.008, 0.052, 0.020);
  vec3 pineMid    = vec3(0.020, 0.132, 0.046);
  vec3 pineTip    = vec3(0.048, 0.215, 0.078);
  float coneRadialAO = mix(0.46, 1.12, smoothstep(0.12, 1.25, length(vWorldPos.xz)));
  float tierShade = 0.76 + 0.24 * sin(vLocalY * 11.5);
  vec3 pineBase = mix(pineDeep, mix(pineMid, pineTip, pineEdge), 0.20 + 0.44 * sunSide + 0.36 * fract(vSeed * 9.3));
  pineBase *= coneRadialAO * tierShade;

  // Tasteful light frost/snow kiss along only the uppermost pine bough tips so the lush green tree stays vivid
  float boughSnowNoise = fract(vSeed * 19.7 + sin(vUV.x * 5.0) * 0.18);
  float boughSnow = smoothstep(0.46, 0.84, vUpBias + (boughSnowNoise - 0.5) * 0.34)
                  * smoothstep(0.14, 0.62, _Seasons.w);

  // Subtle warm golden candlelight bounce on deep velvety green pine needles (preserves rich emerald green!)
  float christmasGlow = smoothstep(0.55, 0.88, _Seasons.w);
  float innerWarmth = (0.55 + 0.45 * (1.0 - pineEdge)) * (0.78 + 0.22 * (1.0 - smoothstep(0.5, 5.2, vLocalY)));
  vec3 pineN = pineBase * (0.56 + 0.34 * sunSide + 0.20 * topGrad)
             + pineBase * vec3(1.18, 1.08, 0.42) * christmasGlow * (0.95 + 0.45 * innerWarmth)
             + vec3(0.045, 0.048, 0.014) * christmasGlow * innerWarmth;
  vec3 snowPineN = vec3(0.68, 0.74, 0.86) * (0.44 + 0.36 * sunSide)
                 + vec3(0.46, 0.28, 0.09) * christmasGlow * 0.55;
  vec3 winN = mix(pineN, snowPineN, boughSnow * 0.26);

  vec3 pineD = pineBase * (0.62 + 0.60 * sunSide + 0.24 * topGrad) * vec3(0.98, 1.06, 0.94);
  vec3 snowPineD = vec3(0.96, 0.97, 1.00) * (0.70 + 0.40 * sunSide) + vec3(0.16, 0.22, 0.32) * (1.0 - sunSide);
  vec3 winD = mix(pineD, snowPineD, boughSnow * 0.32);

  vec3 nightCol = sprN * _Seasons.x + sumN * _Seasons.y + autN * _Seasons.z + winN * _Seasons.w;
  vec3 dayCol   = sprD * _Seasons.x + sumD * _Seasons.y + autD * _Seasons.z + winD * _Seasons.w;
  vec3 col = mix(nightCol, dayCol, _DayAmount);

  float dist = distance(vWorldPos, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(0.65, 0.32, _DayAmount), 1.0);
  col = mix(col, getSky(viewDir), fog);

  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Program 3: Radial Volumetric Crown Halo (tinted dynamically per season)
// ---------------------------------------------------------------------------
export const GLOW_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _AspectRatio;
uniform float _Scale;

out vec2 vUV;

void main(void) {
  vec3 local = aPos * _Scale;
  local.x *= _AspectRatio;
  local.z += .35;
  vec4 pos = _World * vec4(local, 1.0);
  vUV = aUV0;
  gl_Position = _ViewProjection * pos;
}
`;

export const GLOW_FRAG = /* glsl */ `#version 300 es
precision mediump float;

uniform sampler2D _Texture;
uniform float _Opacity;
uniform float _Additive;
uniform float _RayDistance;
uniform vec3 _Tint;

in vec2 vUV;
layout(location = 0) out vec4 fragColor;

vec4 ts(vec2 uv) {
  float a = smoothstep(1., 0.45, length(uv * 2. - 1.));
  float luma = dot(texture(_Texture, uv).rgb, vec3(0.35, 0.45, 0.20));
  return vec4(_Tint * luma * 1.45, a);
}

float IGN(vec2 coord) {
  return fract(52.9829189 * fract(0.06711056 * coord.x + 0.00583715 * coord.y));
}

void main(void) {
  float offset = IGN(gl_FragCoord.xy);
  vec4 sum = vec4(0.0);
  float weightSum = 0.0;
  vec2 centered = vUV - 0.5;
  vec2 scaled = centered * (1. + _RayDistance);
  for (int i = 0; i < 8; i++) {
    float phase = (offset + float(i)) / 8.0;
    vec2 uv = scaled * (1. + phase * _RayDistance) + .5;
    float weight = 1. - phase;
    sum += ts(uv) * weight;
    weightSum += weight;
  }
  vec4 c = sum / weightSum;
  c.xyz *= c.xyz;
  float a = c.w * _Opacity;
  fragColor = vec4(c.xyz * (a * (1.0 + _Additive)), a);
}
`;

// ---------------------------------------------------------------------------
// Program 1: 4-Season Particles (Sakura Petals -> Green Leaves/Fireflies -> Maple Leaves -> Snowflakes)
// ---------------------------------------------------------------------------
export const PARTICLE_VERT = /* glsl */ `#version 300 es
in vec4 aData;

out vec4 vColor;
out vec3 vDayColor;
out float vSpin;
out float vTumble;
out float vTrail;
out float vNearFade;
out float vFirefly;

uniform sampler2D _Positions0;
uniform sampler2D _Positions1;
uniform sampler2D _Positions2;
uniform mat4 _ViewProjection0;
uniform mat4 _ViewProjection1;
uniform mat4 _ViewProjection2;

uniform float _Time;
uniform float _DayAmount;
uniform vec4 _Seasons;
uniform float _IntroBrightness;
uniform float _PointSize;
uniform float _ScreenHeight;
uniform float _Brightness;
uniform vec3 _Color0;
uniform vec3 _Color1;
uniform vec3 _Color2;

void main(void) {
  vec4 data0 = texture(_Positions0, aData.xy);
  vec4 data1 = texture(_Positions1, aData.xy);
  vec4 data2 = texture(_Positions2, aData.xy);

  vec4 screen0 = _ViewProjection0 * vec4(data0.xyz, 1.);
  vec4 screen1 = _ViewProjection1 * vec4(data1.xyz, 1.);
  vec4 screen2 = _ViewProjection2 * vec4(data2.xyz, 1.);

  if (aData.z <= 1.) {
    gl_Position = mix(screen0, screen1, aData.z);
  } else {
    gl_Position = mix(screen1, screen2, aData.z - 1.);
  }

  float age = data0.w;
  float trail = aData.z * 0.5;
  float sizeRand = 0.42 + 0.72 * fract(sin(dot(aData.xy, vec2(127.1, 311.7))) * 43758.5453);
  float seed = fract(sin(dot(aData.xy, vec2(269.5, 183.3))) * 43758.5453);
  float life = smoothstep(.5, .38, abs(age - .5));

  // Autumn maple leaves slightly larger; winter snowflakes soft & varied
  float seasonSize = 1.0 * _Seasons.x + 1.06 * _Seasons.y + 1.24 * _Seasons.z + 0.92 * _Seasons.w;
  float size = life * sizeRand * seasonSize * mix(1.25, 0.55, trail);

  float nearFade = smoothstep(0.55, 2.1, gl_Position.w);
  gl_PointSize = clamp(size * _PointSize * _ScreenHeight / max(gl_Position.w, 0.65), 0.0, 38.0);
  if (size <= 0.001 || gl_Position.w <= 0.45) gl_Position = vec4(2., 2., 2., 1.);

  // Summer night firefly pulse for ~48% of particles
  float isFirefly = _Seasons.y * (1.0 - _DayAmount) * step(0.52, seed);
  float fireflyPulse = 0.45 + 0.55 * sin(_Time * (3.2 + seed * 3.5) + seed * 41.0);
  vFirefly = isFirefly;

  // Night luminous palette (supplied via _Color0..2, modulated for firefly twinkle & Christmas candlelight)
  vec3 c0 = _Color0 * _Color0;
  vec3 c1 = _Color1 * _Color1;
  vec3 c2 = _Color2 * _Color2;
  vec3 c = seed < 0.5 ? mix(c0, c1, seed * 2.0) : mix(c1, c2, (seed - 0.5) * 2.0);
  c = mix(c, vec3(0.92, 1.05, 0.30) * (1.1 + 0.8 * fireflyPulse), isFirefly);
  // Warm golden candlelight glint on Winter Night snowflakes drifting close to the Christmas tree
  float xmasFlakeWarm = smoothstep(0.55, 0.90, _Seasons.w) * exp(-dot(data0.xz, data0.xz) / 22.0);
  c = mix(c, vec3(1.18, 0.88, 0.46), xmasFlakeWarm * 0.68);

  float trailFade = mix(1.45, 0.26, pow(trail, 0.75)) * nearFade;
  vColor = vec4(c * (_Brightness * _IntroBrightness * trailFade), 1.);

  // Day crisp seasonal particle palettes (sakura pink / summer green leaves / autumn crimson-gold / winter snow)
  vec3 dSpr = seed < 0.5
    ? mix(vec3(0.95, 0.34, 0.58), vec3(1.00, 0.66, 0.80), seed * 2.0)
    : mix(vec3(1.00, 0.66, 0.80), vec3(1.00, 0.91, 0.95), (seed - 0.5) * 2.0);
  vec3 dSum = seed < 0.5
    ? mix(vec3(0.10, 0.46, 0.14), vec3(0.26, 0.68, 0.20), seed * 2.0)
    : mix(vec3(0.26, 0.68, 0.20), vec3(0.56, 0.84, 0.28), (seed - 0.5) * 2.0);
  vec3 dAut = seed < 0.5
    ? mix(vec3(0.84, 0.12, 0.08), vec3(0.98, 0.38, 0.08), seed * 2.0)
    : mix(vec3(0.98, 0.38, 0.08), vec3(1.00, 0.72, 0.16), (seed - 0.5) * 2.0);
  vec3 dWin = mix(vec3(0.86, 0.93, 1.00), vec3(1.00, 1.00, 1.00), seed);

  vec3 dc = dSpr * _Seasons.x + dSum * _Seasons.y + dAut * _Seasons.z + dWin * _Seasons.w;
  vDayColor = dc * (0.92 + 0.20 * sin(_Time * 2.2 + seed * 19.0));

  float rotSpeed = (1.6 + seed * 2.8) * mix(1.0, 0.45, _Seasons.w);
  vSpin = _Time * rotSpeed + aData.x * 37.0 + aData.y * 19.0 - trail * 0.45;
  vTumble = _Time * (2.1 + sizeRand * 2.2) + aData.y * 53.0;
  vTrail = trail;
  vNearFade = nearFade * life;
}
`;

export const PARTICLE_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec4 vColor;
in vec3 vDayColor;
in float vSpin;
in float vTumble;
in float vTrail;
in float vNearFade;
in float vFirefly;

uniform float _Hardness;
uniform float _DayAmount;
uniform vec4 _Seasons;

void main(void) {
  vec2 uv = gl_PointCoord.xy * 2. - 1.;
  float cs = cos(vSpin), sn = sin(vSpin);
  vec2 p = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs);
  float flipScale = 0.45 + 0.55 * abs(cos(vTumble));
  vec2 pf = vec2(p.x / flipScale, p.y);

  // 1. Spring: notched sakura petal
  float taperS = mix(0.62, 1.08, smoothstep(-0.85, 0.55, pf.y));
  vec2 qs = vec2(pf.x / max(taperS, 0.25), pf.y * 0.88);
  float notch = exp(-abs(qs.x) * 6.5) * smoothstep(0.1, 0.85, qs.y) * 0.34;
  float distSpring = length(vec2(qs.x * 1.48, qs.y + notch));
  float dS = max(length(vec2(dFdx(distSpring), dFdy(distSpring))), 0.04);
  float shapeSpring = smoothstep(0.86, max(0.86 - dS * 2.2, 0.25), distSpring);

  // 2. Summer: pointed oval green leaf (or soft glowing orb for summer night fireflies)
  float taperL = mix(0.55, 1.12, smoothstep(-0.85, 0.25, pf.y)) * smoothstep(0.95, 0.25, pf.y);
  float distLeaf = length(vec2(pf.x * 1.65 / max(taperL, 0.25), pf.y * 0.92));
  float dL = max(length(vec2(dFdx(distLeaf), dFdy(distLeaf))), 0.04);
  float shapeLeaf = smoothstep(0.86, max(0.86 - dL * 2.2, 0.25), distLeaf);
  float fireflyOrb = smoothstep(0.85, 0.08, length(uv));
  float shapeSummer = mix(shapeLeaf, fireflyOrb, vFirefly);

  // 3. Autumn: sharp 5-point maple leaf
  float rM = length(pf);
  float aM = atan(pf.y, pf.x);
  float starM = 0.52 + 0.48 * pow(0.5 + 0.5 * cos(5.0 * aM - 1.57), 1.4);
  float dM = max(length(vec2(dFdx(rM), dFdy(rM))), 0.04);
  float shapeAutumn = smoothstep(0.92 * starM, max(0.92 * starM - dM * 2.2, 0.2), rM);

  // 4. Winter: soft crystalline 6-point snowflake
  float rW = length(p);
  float aW = atan(p.y, p.x);
  float hexFlake = 0.62 + 0.38 * pow(0.5 + 0.5 * cos(6.0 * aW), 1.6);
  float shapeWinter = smoothstep(0.92 * hexFlake, 0.18, rW);

  float shape =
    shapeSpring * _Seasons.x +
    shapeSummer * _Seasons.y +
    shapeAutumn * _Seasons.z +
    shapeWinter * _Seasons.w;

  float dGlow = max(length(vec2(dFdx(length(uv)), dFdy(length(uv)))), 0.04);
  float glowDisc = smoothstep(1.0, min(1.0 - dGlow, _Hardness * 0.65), length(uv));

  // Night mode: luminous glowing petals/leaves/fireflies/snow with soft motion trails (additive via alpha=0)
  float nightAlpha = mix(max(shape, glowDisc * 0.30), glowDisc * (0.68 - 0.35 * _Seasons.w), smoothstep(0.0, 0.55, vTrail));
  vec3 tint = mix(vec3(1.0), vec3(1.22, 1.16, 1.18), shape * (1.0 - vTrail) * 0.55);
  vec3 nightRGB = vColor.rgb * tint * nightAlpha;

  // Day mode: crisp solid falling petals / leaves / maple leaves / bright snowflakes (premultiplied alpha)
  float dayTrailFade = mix(0.94, 0.06, smoothstep(0.0, 0.40, vTrail));
  float dayAlpha = shape * dayTrailFade * vNearFade;
  float sheen = 0.88 + 0.24 * smoothstep(-0.5, 0.6, p.y);
  vec3 dayRGB = vDayColor * sheen * dayAlpha;

  vec3 outRGB = mix(nightRGB, dayRGB, _DayAmount);
  float outA = dayAlpha * _DayAmount;
  if (outRGB.r + outRGB.g + outRGB.b + outA < 0.001) discard;
  fragcolor = vec4(outRGB, outA);
}
`;

// ---------------------------------------------------------------------------
// Program 2: Dynamic Particle LightMap Splatting onto the Ground
// ---------------------------------------------------------------------------
export const PARTICLE_LIGHTMAP_VERT = /* glsl */ `#version 300 es
in vec2 aUV;

out vec4 vColor;
out vec3 vParticlePos;
out float vSize;

uniform sampler2D _Positions;
uniform float _PointSize;
uniform float _Resolution;
uniform float _Brightness;
uniform float _Amount;
uniform vec3 _Color0;
uniform vec3 _Color1;
uniform vec3 _Color2;
uniform mat4 _TerrainInverse;

void main(void) {
  vec4 data = texture(_Positions, aUV);
  vec3 p = data.xyz;
  vec4 normalized = _TerrainInverse * vec4(p, 1.);
  gl_Position = vec4(normalized.x, normalized.z, 0., 1.);

  float size = smoothstep(.5, .4, abs(data.w - .5)) * (0.45 + 0.55 * aUV.x) * _PointSize;
  gl_PointSize = size * _Resolution;

  float seed = fract(sin(dot(aUV, vec2(269.5, 183.3))) * 43758.5453);
  vec3 c0 = _Color0 * _Color0;
  vec3 c1 = _Color1 * _Color1;
  vec3 c2 = _Color2 * _Color2;
  vec3 c = seed < 0.5
    ? mix(c0, c1, seed * 2.0)
    : mix(c1, c2, (seed - 0.5) * 2.0);

  vColor = vec4(c, 1.) * (_Brightness * _Amount);
  vParticlePos = normalized.xyz;
  vSize = size;
}
`;

export const PARTICLE_LIGHTMAP_FRAG = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) out vec4 fragcolor;

in vec4 vColor;
in vec3 vParticlePos;
in float vSize;

uniform float _Falloff;
uniform float _Resolution;
uniform sampler2D _HeightMap;
uniform float _FloorDrop;

void main(void) {
  vec2 uv = gl_FragCoord.xy / _Resolution;
  vec4 normalHeight = texture(_HeightMap, uv);
  vec3 n = normalize(normalHeight.xyz);
  float h = normalHeight.w + _FloorDrop;

  vec3 p = vec3(uv.x, h, uv.y);
  p.xz = p.xz * 2.0 - 1.0;
  vec3 delta = p - vParticlePos;
  float dist = length(delta);
  if (dist > vSize) discard;

  float brightness = 1.0 - min(dist / vSize, 1.0);
  brightness = pow(brightness, _Falloff);
  brightness *= max(0.0, dot(n, normalize(-delta)));

  fragcolor = vColor * brightness;
}
`;

// ---------------------------------------------------------------------------
// Programs 4, 5, 6: Dual-Kawase Mipmap Bloom + ACES Tonemap + Vignette + Grain
// ---------------------------------------------------------------------------
export const BLOOM_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;

out vec2 vUV;
out vec2 vUV1;
out vec2 vUV2;
out vec2 vUV3;
out vec2 vUV4;

uniform vec2 _SourceTexelSize;
uniform float _RotateSample;

void main(void) {
  vUV = aUV0;
  vUV1 = vUV + vec2(-1., -1.) * _SourceTexelSize;
  vUV2 = vUV + vec2( 1., -1.) * _SourceTexelSize;
  vUV3 = vUV + vec2(-1.,  1.) * _SourceTexelSize;
  vUV4 = vUV + vec2( 1.,  1.) * _SourceTexelSize;

  vUV1 += vec2(-1.,  1.) * _SourceTexelSize * _RotateSample;
  vUV2 += vec2(-1., -1.) * _SourceTexelSize * _RotateSample;
  vUV3 += vec2( 1.,  1.) * _SourceTexelSize * _RotateSample;
  vUV4 += vec2( 1., -1.) * _SourceTexelSize * _RotateSample;

  gl_Position = vec4(aPos, 1.0);
}
`;

export function makeBloomFrag(mode) {
  const define = mode === 'first' ? '#define FIRST_PASS 1' : mode === 'last' ? '#define LAST_PASS 1' : '';
  return /* glsl */ `#version 300 es
${define}
precision highp float;

in vec2 vUV;
in vec2 vUV1;
in vec2 vUV2;
in vec2 vUV3;
in vec2 vUV4;

out vec4 fragColor;

uniform sampler2D _Texture;
uniform float _PassBoost;

#ifdef LAST_PASS
uniform sampler2D _Source;
uniform float _NoiseAmount;
uniform float _VignetteStrength;
uniform vec3 _FloorColor;
uniform float _Floor;

vec2 uf2(uvec2 v) {
  return vec2(v & uvec2(0x7fffffffU)) / float(0x7fffffff);
}
uint baseHash21uu(uvec2 p) {
  p = 1103515245U * ((p >> 1U) ^ (p.yx));
  uint h32 = 1103515245U * ((p.x) ^ (p.y >> 3U));
  return h32 ^ (h32 >> 16);
}
vec2 baseHash12ff(vec2 seed) {
  uint n = baseHash21uu(floatBitsToUint(seed));
  return uf2(uvec2(n, n * 48271U));
}
float triangleNoise(vec2 seed) {
  vec2 h = baseHash12ff(seed);
  return h.x + h.y - 1.;
}

vec3 linearToGamma(vec3 linRGB) {
  return max(1.055 * pow(linRGB, vec3(0.416666667)) - 0.055, vec3(0));
}

vec3 acesTonemap(vec3 color) {
  mat3 m1 = mat3(
    0.59719, 0.07600, 0.02840,
    0.35458, 0.90834, 0.13383,
    0.04823, 0.01566, 0.83777
  );
  mat3 m2 = mat3(
    1.60475, -0.10208, -0.00327,
    -0.53108, 1.10813, -0.07276,
    -0.07367, -0.00605, 1.07602
  );
  vec3 v = m1 * color;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(m2 * (a / b), 0.0, 1.0);
}
#endif

#ifdef FIRST_PASS
uniform float _Threshold;
uniform float _Strength;
vec3 prefilter(in vec3 c) {
  float brightness = max(c.r, max(c.g, c.b));
  float contribution = max(0., brightness - _Threshold);
  return c * (contribution * _Strength * _Strength);
}
#endif

vec3 ts(in vec2 uv) {
  #ifdef FIRST_PASS
    return prefilter(texture(_Texture, uv).xyz);
  #else
    return texture(_Texture, uv).xyz;
  #endif
}

void main(void) {
  vec3 s = ts(vUV1) + ts(vUV2) + ts(vUV3) + ts(vUV4);
  #ifdef LAST_PASS
    vec3 col = s * 0.25;
    col += texture(_Source, vUV).xyz;
    col = acesTonemap(col);
    col = linearToGamma(col);
    vec2 q = vUV - 0.5;
    float vignette = 1. - pow(dot(q, q), 2.) * _VignetteStrength;
    col *= vignette;
    col = max(col, _FloorColor * _Floor);
    col += triangleNoise(gl_FragCoord.xy) * _NoiseAmount;
    fragColor = vec4(clamp(col, 0., 1.), 1.);
  #else
    fragColor = vec4(s * (0.25 * (1. + _PassBoost)), 1.);
  #endif
}
`;
}

// ---------------------------------------------------------------------------
// Seasonal 3D Swaying Wildflowers (Spring blossoms & Autumn cosmos/mums)
// Smooth bud-to-bloom unfolding with zero pop-in
// ---------------------------------------------------------------------------
export const FLOWER_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec3 aUVType;       // (u, v, partType: 0=stem/leaf, 1=blossom corolla)
in vec4 aInstancePos;  // (wx, wz, stemH, yaw)
in vec4 aInstanceMeta; // (headRadius, colorSeed, stagger, speciesSeed)

out vec3 vWorld;
out vec3 vNormal;
out vec2 vTerrainUV;
out vec2 vLocalUV;
out float vPartType;
out float vColorSeed;
out float vSpecies;
out float vBloomOpen;

uniform sampler2D _HeightMap;
uniform mat4 _ViewProjection;
uniform mat4 _TerrainWorld;
uniform mat4 _TerrainInverse;
uniform float _Time;
uniform float _WindStrength;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec4 _Seasons;
uniform float _FlowerSeasonMode; // 0.0 = Spring, 1.0 = Autumn

void main(void) {
  float seasonWeight = mix(_Seasons.x, _Seasons.z, _FlowerSeasonMode);
  float stagger = aInstanceMeta.z;

  // Staggered rolling wave across the meadow so flowers sprout & bloom organically
  float grow = smoothstep(stagger * 0.44, stagger * 0.44 + 0.44, seasonWeight);
  if (grow < 0.008) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  float stemGrow = smoothstep(0.0, 0.58, grow);
  float bloomOpen = smoothstep(0.24, 1.0, grow);

  vec2 baseXZ = aInstancePos.xy;
  vec4 localT = _TerrainInverse * vec4(baseXZ.x, 0.0, baseXZ.y, 1.0);
  vec2 uv = clamp(localT.xz * 0.5 + 0.5, 0.002, 0.998);
  vec4 nh = textureLod(_HeightMap, uv, 0.0);
  float groundY = (_TerrainWorld * vec4(localT.x, nh.w, localT.z, 1.0)).y;

  float stemH = aInstancePos.z * stemGrow;
  float yaw = aInstancePos.w;
  float headRadius = aInstanceMeta.x;
  float partType = aUVType.z;
  float phase = aInstanceMeta.y * 6.28318 + stagger * 9.0;

  // Wind sway matching grass meadow rhythm (slightly airier for taller autumn cosmos)
  float gust1 = sin(_Time * (1.35 + _WindStrength * 0.55) + baseXZ.x * 0.42 + baseXZ.y * 0.28 + phase);
  float gust2 = cos(_Time * (2.15 + _WindStrength * 0.78) - baseXZ.x * 0.82 + baseXZ.y * 0.60);
  float flutter = (gust1 * 0.65 + gust2 * 0.35) * (0.14 + _WindStrength * 0.22);

  vec2 cursorDelta = baseXZ - _CursorLamp.xz;
  float cDist = length(cursorDelta);
  vec2 cursorPush = vec2(0.0);
  if (cDist > 0.001 && _CursorLampOn > 0.01) {
    float pushStrength = smoothstep(2.0, 0.25, cDist) * 0.22 * _CursorLampOn;
    cursorPush = (cursorDelta / cDist) * pushStrength;
  }

  vec3 localPos;
  vec3 localN;
  float hFrac;

  if (partType < 0.5) {
    // Stem & basal leaves rising cleanly from soil
    hFrac = clamp(aPos.y, 0.0, 1.0);
    float widthGrow = smoothstep(0.0, 0.45, grow);
    localPos = vec3(aPos.x * widthGrow, aPos.y * stemH, aPos.z * stemGrow);
    localN = normalize(vec3(0.0, 0.55, 0.85));
  } else {
    // Cupped 3D blossom corolla unfolding from closed bud -> lush open flower
    hFrac = 1.0;
    float rim = length(aPos.xz);
    float budScale = headRadius * mix(0.16, 1.0, pow(bloomOpen, 0.72)) * smoothstep(0.05, 0.35, grow);
    float cupHeight = rim * headRadius * mix(0.85, 0.24, bloomOpen) * smoothstep(0.05, 0.35, grow);
    vec3 cPos = vec3(aPos.x * budScale, cupHeight, aPos.z * budScale);

    // Subtle petal wave flutter on open blossoms
    float petalBob = sin(_Time * 3.1 + phase + aPos.x * 3.0) * 0.008 * rim * bloomOpen * (0.5 + _WindStrength * 0.5);
    cPos.y += petalBob;

    // Tilt blossom gracefully toward sun/outward as it opens
    float tilt = mix(0.10, 0.44 + 0.16 * aInstanceMeta.w, bloomOpen);
    float ct = cos(tilt), st = sin(tilt);
    vec3 tiltedPos = vec3(
      cPos.x,
      cPos.y * ct - cPos.z * st,
      cPos.y * st + cPos.z * ct
    );
    vec3 tiltedN = normalize(vec3(aPos.x * 0.25, ct, st + aPos.z * 0.25));

    // Attach to stem tip
    localPos = vec3(0.0, stemH, 0.07 * stemGrow) + tiltedPos;
    localN = tiltedN;
  }

  float cosY = cos(yaw), sinY = sin(yaw);
  vec3 rotPos = vec3(
    localPos.x * cosY - localPos.z * sinY,
    localPos.y,
    localPos.x * sinY + localPos.z * cosY
  );
  vec3 rotN = vec3(
    localN.x * cosY - localN.z * sinY,
    localN.y,
    localN.x * sinY + localN.z * cosY
  );

  float bend = hFrac * hFrac;
  rotPos.x += (flutter + 0.08 * _WindStrength) * bend * stemH + cursorPush.x * bend;
  rotPos.z += (flutter * 0.45) * bend * stemH + cursorPush.y * bend;
  rotPos.y -= bend * abs(flutter) * 0.10 * stemH;

  vec3 worldPos = vec3(baseXZ.x, groundY - 0.025, baseXZ.y) + rotPos;
  gl_Position = _ViewProjection * vec4(worldPos, 1.0);

  vWorld = worldPos;
  vNormal = normalize(mix(normalize(nh.xyz), normalize(rotN), 0.72));
  vTerrainUV = uv;
  vLocalUV = aUVType.xy;
  vPartType = partType;
  vColorSeed = aInstanceMeta.y;
  vSpecies = aInstanceMeta.w;
  vBloomOpen = bloomOpen;
}
`;

export const FLOWER_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec3 vWorld;
in vec3 vNormal;
in vec2 vTerrainUV;
in vec2 vLocalUV;
in float vPartType;
in float vColorSeed;
in float vSpecies;
in float vBloomOpen;

uniform sampler2D _LightMap;
uniform sampler2D _ParticleLightMap;
uniform float _ParticleLightMax;
uniform vec3 _LightColor;
uniform vec3 _CameraPosition;
uniform float _FogDensity;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec3 _CursorLampColor;
uniform float _CursorLampIntensity;
uniform float _CursorLampRadius;
uniform float _FlowerSeasonMode;

${SKY_INCLUDE}

void main(void) {
  vec3 albedo;
  float emissiveBoost = 0.0;

  if (vPartType < 0.5) {
    // Stem & basal leaves
    vec3 sprStem = mix(vec3(0.06, 0.24, 0.07), vec3(0.18, 0.48, 0.14), vLocalUV.y);
    vec3 autStem = mix(vec3(0.14, 0.18, 0.06), vec3(0.32, 0.34, 0.12), vLocalUV.y);
    albedo = mix(sprStem, autStem, _FlowerSeasonMode);
  } else {
    float r = length(vLocalUV);
    float a = atan(vLocalUV.y, vLocalUV.x);
    float petalMask = 0.0;
    float centerMask = 0.0;
    vec3 petalCol = vec3(1.0);
    vec3 centerCol = vec3(1.0, 0.80, 0.18);

    if (_FlowerSeasonMode < 0.5) {
      // --- SPRING WILDFLOWERS ---
      if (vSpecies < 0.36) {
        // 5-petal vibrant spring blossom / buttercup / sakura-pink / coral poppy
        float p5 = 0.64 + 0.34 * cos(5.0 * a) - 0.06 * pow(max(0.0, cos(5.0 * a)), 6.0);
        petalMask = smoothstep(p5, p5 * 0.78, r);
        centerMask = smoothstep(0.24, 0.08, r);
        if (vColorSeed < 0.36) {
          // Sunny buttercup yellow
          petalCol = mix(vec3(1.00, 0.76, 0.10), vec3(1.00, 0.92, 0.36), smoothstep(0.15, 0.85, r));
          centerCol = vec3(0.86, 0.46, 0.06);
        } else if (vColorSeed < 0.72) {
          // Rosy sakura-blush wildflower
          petalCol = mix(vec3(0.98, 0.42, 0.68), vec3(1.00, 0.82, 0.90), smoothstep(0.15, 0.85, r));
          centerCol = vec3(1.00, 0.84, 0.26);
        } else {
          // Warm spring coral-peach poppy
          petalCol = mix(vec3(0.98, 0.38, 0.32), vec3(1.00, 0.68, 0.48), smoothstep(0.15, 0.85, r));
          centerCol = vec3(0.98, 0.82, 0.22);
        }
      } else if (vSpecies < 0.70) {
        // 8-petal crisp white meadow daisy with sunny gold eye
        float p8 = 0.54 + 0.44 * pow(0.5 + 0.5 * cos(8.0 * a), 1.35);
        petalMask = smoothstep(p8, p8 * 0.76, r);
        centerMask = smoothstep(0.32, 0.14, r);
        petalCol = mix(vec3(0.96, 0.94, 0.90), vec3(1.00, 0.99, 0.97), smoothstep(0.2, 0.9, r));
        centerCol = vec3(1.00, 0.78, 0.12);
      } else {
        // 6-petal periwinkle / spring lavender-blue starflower
        float p6 = 0.58 + 0.38 * pow(0.5 + 0.5 * cos(6.0 * a), 1.25);
        petalMask = smoothstep(p6, p6 * 0.78, r);
        centerMask = smoothstep(0.22, 0.08, r);
        petalCol = vColorSeed < 0.5
          ? mix(vec3(0.42, 0.58, 0.98), vec3(0.72, 0.84, 1.00), smoothstep(0.15, 0.85, r))
          : mix(vec3(0.68, 0.46, 0.96), vec3(0.88, 0.76, 1.00), smoothstep(0.15, 0.85, r));
        centerCol = vec3(1.00, 0.92, 0.48);
      }
      emissiveBoost = 0.22;
    } else {
      // --- AUTUMN FLOWERS (Cosmos & Golden Chrysanthemums) ---
      if (vSpecies < 0.64) {
        // 8-petal iconic Korean Autumn Cosmos (코스모스)
        float c8 = 0.52 + 0.46 * pow(0.5 + 0.5 * cos(8.0 * a), 1.45)
                 - 0.05 * pow(max(0.0, cos(8.0 * a)), 8.0);
        petalMask = smoothstep(c8, c8 * 0.75, r);
        centerMask = smoothstep(0.26, 0.11, r);
        if (vColorSeed < 0.42) {
          // Deep magenta-rose cosmos
          petalCol = mix(vec3(0.82, 0.16, 0.44), vec3(0.98, 0.44, 0.68), smoothstep(0.15, 0.88, r));
        } else if (vColorSeed < 0.76) {
          // Soft blush-pink cosmos
          petalCol = mix(vec3(0.94, 0.48, 0.66), vec3(1.00, 0.78, 0.86), smoothstep(0.15, 0.88, r));
        } else {
          // Pure ivory-white autumn cosmos
          petalCol = mix(vec3(0.95, 0.88, 0.86), vec3(1.00, 0.98, 0.96), smoothstep(0.15, 0.88, r));
        }
        centerCol = vec3(1.00, 0.74, 0.12);
      } else {
        // Fluffy multi-petal golden chrysanthemum / marigold (국화/금잔화)
        float m12 = 0.68 + 0.28 * pow(0.5 + 0.5 * cos(12.0 * a), 1.2);
        petalMask = smoothstep(m12, m12 * 0.78, r);
        centerMask = smoothstep(0.28, 0.10, r);
        petalCol = vColorSeed < 0.55
          ? mix(vec3(0.92, 0.48, 0.06), vec3(1.00, 0.80, 0.18), smoothstep(0.15, 0.88, r))
          : mix(vec3(0.86, 0.24, 0.08), vec3(1.00, 0.54, 0.14), smoothstep(0.15, 0.88, r));
        centerCol = vec3(0.76, 0.30, 0.04);
      }
      emissiveBoost = 0.18;
    }

    if (petalMask < 0.25) discard;

    // Bud starts gently green-tinted before unfurling into saturated full petal color
    vec3 budGreen = vec3(0.24, 0.46, 0.18);
    vec3 fullColor = mix(petalCol, centerCol, centerMask);
    albedo = mix(mix(budGreen, fullColor, 0.45), fullColor, smoothstep(0.05, 0.65, vBloomOpen));
  }

  vec3 bake = min(texture(_LightMap, vTerrainUV).xyz, vec3(1.0));
  vec3 viewDir = normalize(vWorld - _CameraPosition);
  vec3 sunDir = normalize(_SkyLightDirection);

  // Night lighting
  float bakeSkySq = bake.r * bake.r;
  vec3 nightSky = bakeSkySq * (_SkyColor * 0.90 + vec3(0.10, 0.14, 0.12));
  vec3 nightTree = bake.y * _LightColor * _LightColor * 1.15;
  vec3 nightTotal = nightSky + nightTree + vec3(emissiveBoost * vBloomOpen) * 0.32;

  // Day sunlight + delicate petal translucency
  float canopyShade = mix(1.0, 0.54, smoothstep(0.15, 0.85, bake.y));
  float sunWrap = max(dot(vNormal, sunDir) * 0.55 + 0.45, 0.0);
  float backlit = pow(max(0.0, dot(viewDir, sunDir)), 3.0) * vPartType * canopyShade;
  vec3 daySun = mix(vec3(1.18, 1.08, 0.92), vec3(1.26, 0.96, 0.68), _FlowerSeasonMode) * (0.42 + 0.82 * sunWrap) * canopyShade;
  vec3 daySkyFill = vec3(0.32, 0.44, 0.58) * 0.68;
  vec3 dayTotal = daySun + daySkyFill + vec3(0.45) * backlit;

  vec3 particleLight = texture(_ParticleLightMap, vTerrainUV).rgb;
  float peak = max(particleLight.r, max(particleLight.g, particleLight.b));
  particleLight /= pow(1.0 + pow(peak / _ParticleLightMax, 3.0), 1.0 / 3.0);

  vec3 lighting = mix(nightTotal, dayTotal, _DayAmount) + particleLight * mix(1.10, 0.14, _DayAmount);
  vec3 col = lighting * albedo;

  if (_CursorLampOn > 0.001) {
    vec3 L = _CursorLamp - vWorld;
    float d = length(L);
    float rr = _CursorLampRadius * _CursorLampRadius;
    float att = _CursorLampIntensity / pow(1.0 + d * d / rr, 2.0);
    float wrap = max(dot(vNormal, L / max(d, 1e-4)) * 0.5 + 0.5, 0.0);
    vec3 lampCol = mix(_CursorLampColor * _CursorLampColor, vec3(1.0, 0.94, 0.82), _DayAmount);
    col += albedo * lampCol * att * wrap * _CursorLampOn * mix(1.15, 0.32, _DayAmount);
  }

  float dist = distance(vWorld, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(1.0, 0.48, _DayAmount), 1.0);
  col = mix(col, getSky(viewDir), fog);

  fragcolor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Instanced 3D Piled Fallen Autumn Leaves (staggered gentle settle + snow burial)
// ---------------------------------------------------------------------------
export const FALLEN_LEAF_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV;
in vec4 aInstancePos;  // (wx, wz, pileLift, yaw)
in vec4 aInstanceMeta; // (leafSize, colorSeed, stagger, tiltSeed)

out vec3 vWorld;
out vec3 vNormal;
out vec2 vTerrainUV;
out vec2 vUV;
out float vColorSeed;
out float vShapeSeed;
out float vFrostAmount;

uniform sampler2D _HeightMap;
uniform mat4 _ViewProjection;
uniform mat4 _TerrainWorld;
uniform mat4 _TerrainInverse;
uniform float _Time;
uniform float _WindStrength;
uniform vec4 _Seasons;

void main(void) {
  float stagger = aInstanceMeta.z;
  float arrive = smoothstep(stagger * 0.48, stagger * 0.48 + 0.44, _Seasons.z);
  if (arrive < 0.008) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  float settle = 1.0 - pow(1.0 - arrive, 2.4);

  vec2 baseXZ = aInstancePos.xy;
  vec4 localT = _TerrainInverse * vec4(baseXZ.x, 0.0, baseXZ.y, 1.0);
  vec2 uv = clamp(localT.xz * 0.5 + 0.5, 0.002, 0.998);
  vec4 nh = textureLod(_HeightMap, uv, 0.0);
  vec3 terrainN = normalize(nh.xyz);
  float groundY = (_TerrainWorld * vec4(localT.x, nh.w, localT.z, 1.0)).y;

  // Build tangent frame aligned to terrain slope so leaves hug hills naturally
  vec3 tangentX = normalize(cross(vec3(0.0, 0.0, 1.0), terrainN));
  vec3 tangentZ = normalize(cross(terrainN, tangentX));

  float leafSize = aInstanceMeta.x * settle;
  float yaw = aInstancePos.w + (1.0 - settle) * 1.5;
  float tiltSeed = aInstanceMeta.w;

  // Subtle rustle shiver on top leaves during strong breeze / Wind Rush
  float rustle = sin(_Time * (4.2 + tiltSeed * 3.0) + baseXZ.x * 3.1 + baseXZ.y * 2.7)
               * max(0.0, _WindStrength - 0.75) * 0.018 * (0.4 + aInstancePos.z * 8.0);

  float cs = cos(yaw), sn = sin(yaw);
  vec3 lp = vec3(
    (aPos.x * cs - aPos.z * sn) * leafSize,
    aPos.y * leafSize * 2.4 + rustle * (0.5 + 0.5 * aUV.x),
    (aPos.x * sn + aPos.z * cs) * leafSize
  );

  // Subtle natural resting pitch/roll variation inside the pile
  float tiltAng = (tiltSeed - 0.5) * 0.42;
  lp.y += (aUV.x * tiltAng + aUV.y * (aInstanceMeta.y - 0.5) * 0.36) * leafSize * 0.45;

  // Gently flutter downward from slightly above as Autumn deepens; tuck into snow in Winter
  float dropY = (1.0 - settle) * 0.22;
  float snowSink = smoothstep(0.04, 0.65, _Seasons.w) * 0.06;
  float pileY = aInstancePos.z * settle + dropY - snowSink;

  vec3 worldPos = vec3(baseXZ.x, groundY + pileY, baseXZ.y)
    + tangentX * lp.x
    + terrainN * lp.y
    + tangentZ * lp.z;

  gl_Position = _ViewProjection * vec4(worldPos, 1.0);
  vWorld = worldPos;
  vNormal = normalize(terrainN + tangentX * (tiltAng * 0.6) + tangentZ * ((aInstanceMeta.y - 0.5) * 0.5));
  vTerrainUV = uv;
  vUV = aUV;
  vColorSeed = aInstanceMeta.y;
  vShapeSeed = tiltSeed;
  vFrostAmount = smoothstep(0.05, 0.55, _Seasons.w);
}
`;

export const FALLEN_LEAF_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec3 vWorld;
in vec3 vNormal;
in vec2 vTerrainUV;
in vec2 vUV;
in float vColorSeed;
in float vShapeSeed;
in float vFrostAmount;

uniform sampler2D _LightMap;
uniform sampler2D _ParticleLightMap;
uniform float _ParticleLightMax;
uniform vec3 _LightColor;
uniform vec3 _CameraPosition;
uniform float _FogDensity;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec3 _CursorLampColor;
uniform float _CursorLampIntensity;
uniform float _CursorLampRadius;

${SKY_INCLUDE}

void main(void) {
  float alpha = 0.0;
  float vein = 0.0;

  if (vShapeSeed < 0.72) {
    // 5-pointed autumn maple leaf
    float r = length(vUV);
    float a = atan(vUV.y, vUV.x);
    float star = 0.46 + 0.50 * pow(0.5 + 0.5 * cos(5.0 * a - 1.57), 1.48);
    alpha = smoothstep(star, star * 0.70, r);
    vein = smoothstep(0.08, 0.015, abs(sin(2.5 * a))) * smoothstep(0.75, 0.05, r) * 0.25;
  } else {
    // Pointed oval oak/birch autumn leaf
    float taper = mix(0.58, 1.06, smoothstep(-0.9, 0.35, vUV.y));
    float d = length(vec2(vUV.x * 1.65 / max(taper, 0.25), vUV.y * 0.95));
    alpha = smoothstep(0.92, 0.68, d);
    vein = smoothstep(0.07, 0.015, abs(vUV.x)) * smoothstep(0.85, 0.0, abs(vUV.y)) * 0.25;
  }

  if (alpha < 0.28) discard;

  // Rich autumn fallen leaf palette: crimson, scarlet, tangerine, amber-gold, warm russet
  vec3 cCrimson = vec3(0.68, 0.09, 0.06);
  vec3 cOrange  = vec3(0.92, 0.32, 0.07);
  vec3 cGold    = vec3(0.96, 0.64, 0.14);
  vec3 cRusset  = vec3(0.48, 0.19, 0.08);

  vec3 leafCol;
  if (vColorSeed < 0.32) {
    leafCol = mix(cCrimson, cOrange, vColorSeed / 0.32);
  } else if (vColorSeed < 0.68) {
    leafCol = mix(cOrange, cGold, (vColorSeed - 0.32) / 0.36);
  } else {
    leafCol = mix(cGold, cRusset, (vColorSeed - 0.68) / 0.32);
  }
  leafCol += vec3(0.16, 0.09, 0.02) * vein;
  // Soft frost dusting as Winter snow arrives
  leafCol = mix(leafCol, vec3(0.86, 0.92, 0.98), vFrostAmount * 0.80);

  vec3 bake = min(texture(_LightMap, vTerrainUV).xyz, vec3(1.0));
  vec3 viewDir = normalize(vWorld - _CameraPosition);
  vec3 sunDir = normalize(_SkyLightDirection);

  float bakeSkySq = bake.r * bake.r;
  vec3 nightSky = bakeSkySq * (_SkyColor * 0.85 + vec3(0.10, 0.06, 0.04));
  vec3 nightTree = bake.y * _LightColor * _LightColor * 1.15;
  vec3 nightTotal = nightSky + nightTree;

  float canopyShade = mix(1.0, 0.50, smoothstep(0.15, 0.85, bake.y));
  float sunDiff = max(dot(vNormal, sunDir), 0.0);
  vec3 daySun = vec3(1.26, 0.96, 0.68) * (0.34 + 0.86 * sunDiff) * canopyShade;
  vec3 daySky = vec3(0.32, 0.36, 0.50) * 0.65;
  vec3 dayTotal = daySun + daySky;

  vec3 particleLight = texture(_ParticleLightMap, vTerrainUV).rgb;
  float peak = max(particleLight.r, max(particleLight.g, particleLight.b));
  particleLight /= pow(1.0 + pow(peak / _ParticleLightMax, 3.0), 1.0 / 3.0);

  vec3 lighting = mix(nightTotal, dayTotal, _DayAmount) + particleLight * mix(1.05, 0.14, _DayAmount);
  vec3 col = lighting * leafCol;

  if (_CursorLampOn > 0.001) {
    vec3 L = _CursorLamp - vWorld;
    float d = length(L);
    float rr = _CursorLampRadius * _CursorLampRadius;
    float att = _CursorLampIntensity / pow(1.0 + d * d / rr, 2.0);
    float wrap = max(dot(vNormal, L / max(d, 1e-4)) * 0.5 + 0.5, 0.0);
    vec3 lampCol = mix(_CursorLampColor * _CursorLampColor, vec3(1.0, 0.94, 0.82), _DayAmount);
    col += leafCol * lampCol * att * wrap * _CursorLampOn * mix(1.0, 0.30, _DayAmount);
  }

  float dist = distance(vWorld, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(1.0, 0.48, _DayAmount), 1.0);
  col = mix(col, getSky(viewDir), fog);

  fragcolor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Sculpted 3D Winter Snowman — staged organic snow-swirl rise ("슈우욱")
// ---------------------------------------------------------------------------
export const SNOWMAN_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec3 aNormal;
in vec4 aPartMeta; // (stageStart, matId, anchorY, aux)

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _Time;
uniform float _WindStrength;
uniform vec4 _Seasons;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out float vMatId;
out float vFormShimmer;

void main(void) {
  float stageStart = aPartMeta.x;
  float matId = aPartMeta.y;
  float anchorY = aPartMeta.z;
  float aux = aPartMeta.w;

  // Snowman rises smoothly only AFTER fresh white snow has fully blanketed the meadow (62% -> 98% Winter)
  float snowProg = smoothstep(0.62, 0.98, _Seasons.w);
  float partP = smoothstep(stageStart * 0.66, stageStart * 0.66 + 0.34, snowProg);

  if (partP < 0.003) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vLocalPos = vec3(0.0);
    vNormal = vec3(0.0, 1.0, 0.0);
    vMatId = matId;
    vFormShimmer = 0.0;
    return;
  }

  // Silky cubic-out ease so every snowball & accessory swells/settles smoothly
  float eased = 1.0 - pow(1.0 - partP, 3.0);

  vec3 pivot = vec3(0.0, anchorY, 0.0);
  vec3 rel = aPos - pivot;
  vec3 nLocal = aNormal;

  if (aux < -0.5) {
    // Top hat settles gently downward onto the head as the finishing touch
    float dropY = (1.0 - eased) * 0.36;
    float spin = (1.0 - eased) * 0.40;
    float cs = cos(spin), sn = sin(spin);
    rel = vec3(rel.x * cs - rel.z * sn, rel.y, rel.x * sn + rel.z * cs) * eased;
    nLocal = vec3(nLocal.x * cs - nLocal.z * sn, nLocal.y, nLocal.x * sn + nLocal.z * cs);
    rel.y += dropY;
  } else {
    // Snowballs & details swell smoothly upward from the snowdrift with a soft winter swirl
    float sXZ = eased;
    float sY = pow(eased, 0.84);
    float swirl = (1.0 - eased) * (1.0 - eased) * 0.58;
    float cs = cos(swirl), sn = sin(swirl);
    vec3 scaled = vec3(rel.x * sXZ, rel.y * sY, rel.z * sXZ);
    rel = vec3(scaled.x * cs - scaled.z * sn, scaled.y, scaled.x * sn + scaled.z * cs);
    nLocal = vec3(nLocal.x * cs - nLocal.z * sn, nLocal.y, nLocal.x * sn + nLocal.z * cs);
    rel.y -= (1.0 - eased) * 0.24;

    // Gentle winter breeze flutter on hanging scarf tails (aux > 0)
    if (aux > 0.01) {
      float scarfSway = sin(_Time * (2.3 + _WindStrength * 0.7) + aPos.y * 5.0) * (0.022 + _WindStrength * 0.026) * aux * eased;
      rel.x += scarfSway;
      rel.z += abs(scarfSway) * 0.45;
    }
  }

  vec3 local = pivot + rel;
  vec4 world = _World * vec4(local, 1.0);
  vWorldPos = world.xyz;
  vLocalPos = aPos;
  vNormal = normalize((_World * vec4(nLocal, 0.0)).xyz);
  vMatId = matId;
  // Subtle icy shimmer along the forming wavefront as snow swirls into shape
  vFormShimmer = sin(partP * 3.14159265) * 0.35;
  gl_Position = _ViewProjection * world;
}
`;

export const SNOWMAN_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in float vMatId;
in float vFormShimmer;

uniform vec3 _CameraPosition;
uniform vec3 _LightPosition;
uniform vec3 _LightColor;
uniform float _FogDensity;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec3 _CursorLampColor;
uniform float _CursorLampIntensity;
uniform float _CursorLampRadius;

layout(location = 0) out vec4 fragColor;

${SKY_INCLUDE}

void main(void) {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(_CameraPosition - vWorldPos);
  vec3 Lsun = normalize(_SkyLightDirection);
  float sunDiff = max(dot(N, Lsun), 0.0);
  float wrapDiff = max(dot(N, Lsun) * 0.5 + 0.5, 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  vec3 H = normalize(Lsun + V);

  vec3 albedo = vec3(0.92, 0.95, 0.99);
  float specPower = 18.0;
  float specStrength = 0.08;
  float isSnow = 0.0;

  if (vMatId < 0.5) {
    // 0: Hand-packed sparkling snow
    isSnow = 1.0;
    float grain = 0.94 + 0.06 * sin(vLocalPos.x * 32.0 + vLocalPos.y * 28.0) * cos(vLocalPos.z * 30.0);
    albedo = vec3(0.93, 0.96, 1.00) * grain;
    specPower = 24.0;
    specStrength = 0.14;
  } else if (vMatId < 1.5) {
    // 1: Cozy knitted crimson scarf with subtle rib knit texture
    float knit = 0.88 + 0.12 * sin(vLocalPos.y * 110.0 + sin(vLocalPos.x * 45.0) * 0.8);
    float stripe = smoothstep(0.65, 0.85, sin(vLocalPos.y * 34.0)) * 0.12;
    albedo = mix(vec3(0.76, 0.11, 0.16), vec3(0.94, 0.86, 0.78), stripe) * knit;
    specPower = 10.0;
    specStrength = 0.05;
  } else if (vMatId < 2.5) {
    // 2: Glossy dark coal eyes, smile, buttons
    albedo = vec3(0.05, 0.055, 0.07);
    specPower = 64.0;
    specStrength = 0.55;
  } else if (vMatId < 3.5) {
    // 3: Vibrant tapered orange carrot nose with fine rings
    float rings = 0.92 + 0.08 * sin(vLocalPos.z * 95.0);
    albedo = vec3(0.96, 0.42, 0.08) * rings;
    specPower = 20.0;
    specStrength = 0.16;
  } else if (vMatId < 4.5) {
    // 4: Natural dark wood twig arms
    float bark = 0.85 + 0.15 * sin(vLocalPos.x * 40.0 + vLocalPos.y * 25.0);
    albedo = vec3(0.22, 0.13, 0.10) * bark;
    specPower = 12.0;
    specStrength = 0.06;
  } else if (vMatId < 5.5) {
    // 5: Classic dark charcoal-navy wool top hat
    albedo = vec3(0.09, 0.11, 0.15);
    specPower = 14.0;
    specStrength = 0.10;
  } else {
    // 6: Matching crimson hat ribbon
    albedo = vec3(0.78, 0.12, 0.17);
    specPower = 28.0;
    specStrength = 0.22;
  }

  // Soft vertical AO where snowballs meet each other and the snowdrift base
  float neckAO = 1.0 - 0.22 * exp(-pow((vLocalPos.y - 1.38) * 9.0, 2.0)) * isSnow;
  float waistAO = 1.0 - 0.24 * exp(-pow((vLocalPos.y - 0.78) * 7.5, 2.0)) * isSnow;
  float baseAO = mix(0.78, 1.0, smoothstep(-0.02, 0.30, vLocalPos.y));
  float ao = neckAO * waistAO * baseAO;

  // --- Night lighting (cool moonlight balanced with cozy warm golden Christmas tree candlelight!) ---
  vec3 Ltree = normalize(_LightPosition - vWorldPos);
  float treeWrap = max(dot(N, Ltree) * 0.58 + 0.42, 0.0);
  float treeDiff = max(dot(N, Ltree), 0.0);
  float xmasGlow = smoothstep(0.55, 0.90, _Seasons.w);
  vec3 snowNightShadow = vec3(0.24, 0.34, 0.56);
  vec3 nightAmbient = mix(vec3(0.14, 0.20, 0.32), snowNightShadow, isSnow) * (0.46 + 0.30 * max(N.y, 0.0));
  vec3 nightMoon = vec3(0.76, 0.84, 1.00) * (sunDiff * 0.56 + wrapDiff * 0.18);
  vec3 treeCandle = vec3(1.18, 0.72, 0.26) * (treeDiff * 0.62 + treeWrap * 0.34) * xmasGlow;
  float nightSpec = pow(max(dot(N, H), 0.0), specPower) * specStrength;
  vec3 Htree = normalize(Ltree + V);
  float treeSpec = pow(max(dot(N, Htree), 0.0), specPower) * specStrength * xmasGlow;
  vec3 nightCol = albedo * (nightAmbient + nightMoon + treeCandle) * ao
                + vec3(0.80, 0.88, 1.02) * (nightSpec + rim * 0.24 * isSnow)
                + vec3(1.15, 0.78, 0.34) * (treeSpec * 0.85 + rim * treeWrap * 0.30 * isSnow * xmasGlow);

  // --- Day lighting (warm crisp winter sun + sky-blue snow subsurface shadows) ---
  vec3 daySun = vec3(1.12, 1.08, 1.02) * (sunDiff * 0.82 + wrapDiff * 0.20);
  vec3 daySky = mix(vec3(0.32, 0.42, 0.56), vec3(0.42, 0.56, 0.78), isSnow) * (0.46 + 0.44 * max(N.y, 0.0));
  float daySpec = pow(max(dot(N, H), 0.0), specPower) * specStrength;
  vec3 dayCol = albedo * (daySun + daySky) * ao + vec3(1.02, 1.00, 0.98) * (daySpec + rim * 0.20 * isSnow);

  vec3 col = mix(nightCol, dayCol, _DayAmount);

  // Crystalline micro-sparkle glints on the snowballs
  if (isSnow > 0.5) {
    vec3 spCell = floor(vLocalPos * 28.0);
    float spRand = fract(sin(dot(spCell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
    float glintPhase = fract(spRand * 17.3 + dot(V.xz, vec2(4.3, 5.1)));
    float sparkle = step(0.968, spRand) * smoothstep(0.84, 1.0, sin(glintPhase * 6.28318));
    col += vec3(0.88, 0.96, 1.08) * sparkle * mix(0.65, 1.0, _DayAmount);
  }

  // Soft icy frost shimmer while swirling/rising into form
  col += vec3(0.65, 0.86, 1.08) * (rim * 0.7 + 0.25) * vFormShimmer * mix(0.65, 0.40, _DayAmount);

  // Warm cursor lamp bounce
  if (_CursorLampOn > 0.001) {
    vec3 L = _CursorLamp - vWorldPos;
    float d = length(L);
    float rr = _CursorLampRadius * _CursorLampRadius;
    float att = _CursorLampIntensity / pow(1.0 + d * d / rr, 2.0);
    float wrap = max(dot(N, L / max(d, 1e-4)) * 0.5 + 0.5, 0.0);
    vec3 lampCol = mix(_CursorLampColor * _CursorLampColor, vec3(1.0, 0.94, 0.82), _DayAmount);
    col += albedo * lampCol * att * wrap * _CursorLampOn * mix(0.85, 0.25, _DayAmount);
  }

  float dist = distance(vWorldPos, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(0.65, 0.32, _DayAmount), 1.0);
  vec3 viewDir = normalize(vWorldPos - _CameraPosition);
  col = mix(col, getSky(viewDir), fog);

  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Winter Christmas Tree Glossy Ornaments, 3D Golden Star Topper & Wrapped Gift Boxes
// Emerges smoothly (58% -> 92% Winter) after snow & pine settle
// ---------------------------------------------------------------------------
export const CHRISTMAS_DECOR_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec3 aNormal;
in vec4 aCenterStage; // (cx, cy, cz, stageStart)
in float aMatId;      // 0=ruby, 1=gold, 2=copper, 3=champagne, 4=cap, 5=star, 6..10=gift wraps, 11..12=ribbons

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _Time;
uniform float _WindStrength;
uniform vec4 _Seasons;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out float vMatId;
out float vAppear;

void main(void) {
  float stageStart = aCenterStage.w;
  float p = smoothstep(stageStart, stageStart + 0.15, _Seasons.w);
  if (p < 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWorldPos = vec3(0.0);
    vLocalPos = vec3(0.0);
    vNormal = vec3(0.0, 1.0, 0.0);
    vMatId = aMatId;
    vAppear = 0.0;
    return;
  }

  float eased = 1.0 - pow(1.0 - p, 3.0);
  vec3 center = aCenterStage.xyz;
  vec3 rel = aPos - center;
  vec3 nLocal = aNormal;
  bool isGift = aMatId > 5.5;

  if (isGift) {
    // Wrapped gift boxes rise smoothly up out of the snowy base with a soft settle twist (no wind sway)
    float twist = (1.0 - eased) * 0.28;
    float cs = cos(twist), sn = sin(twist);
    vec3 scaled = vec3(rel.x * eased, rel.y * pow(eased, 0.85), rel.z * eased);
    rel = vec3(scaled.x * cs - scaled.z * sn, scaled.y, scaled.x * sn + scaled.z * cs);
    nLocal = vec3(nLocal.x * cs - nLocal.z * sn, nLocal.y, nLocal.x * sn + nLocal.z * cs);
    center.y -= (1.0 - eased) * 0.14;
  } else if (aMatId > 4.5) {
    // 3D golden star topper rotates gently & rises softly into its crown mount
    float spin = _Time * 0.45 + (1.0 - eased) * 1.4;
    float cs = cos(spin), sn = sin(spin);
    rel = vec3(rel.x * cs - rel.z * sn, rel.y, rel.x * sn + rel.z * cs) * eased;
    nLocal = vec3(nLocal.x * cs - nLocal.z * sn, nLocal.y, nLocal.x * sn + nLocal.z * cs);
    center.y -= (1.0 - eased) * 0.22;
  } else {
    rel *= eased;
  }

  vec3 local = center + rel;

  // Match tree trunk & foliage gentle wind sway (skip for grounded gift boxes)
  if (!isGift) {
    float hFactor = smoothstep(0.4, 4.8, local.y);
    float swayPhase = _Time * (1.15 + _WindStrength * 0.4) + local.x * 0.9 + local.z * 0.7;
    float sway = sin(swayPhase) * 0.055 * (0.45 + _WindStrength * 0.85) * hFactor;
    local.x += sway;
    local.z += sway * 0.45;
  }

  vec4 world = _World * vec4(local, 1.0);
  vWorldPos = world.xyz;
  vLocalPos = aPos - aCenterStage.xyz;
  vNormal = normalize((_World * vec4(nLocal, 0.0)).xyz);
  vMatId = aMatId;
  vAppear = eased;
  gl_Position = _ViewProjection * world;
}
`;

export const CHRISTMAS_DECOR_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in float vMatId;
in float vAppear;

uniform vec3 _CameraPosition;
uniform float _Time;
uniform float _FogDensity;

layout(location = 0) out vec4 fragColor;

${SKY_INCLUDE}

void main(void) {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(_CameraPosition - vWorldPos);
  vec3 Lsun = normalize(_SkyLightDirection);
  vec3 H = normalize(Lsun + V);
  float sunDiff = max(dot(N, Lsun), 0.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float spec = pow(max(dot(N, H), 0.0), 64.0);
  vec3 R = reflect(-V, N);
  vec3 envRefl = getSky(R);

  vec3 col;
  if (vMatId > 5.5) {
    // 6..12: Wrapped 3D Christmas Gift Boxes & Satin Ribbons
    vec3 baseCol = vec3(0.80, 0.10, 0.14);
    float isRibbon = step(10.5, vMatId);
    float specPow = mix(18.0, 48.0, isRibbon);
    float specStr = mix(0.16, 0.75, isRibbon);

    if (vMatId < 6.5) {
      // 6: Deep Festive Crimson gift wrap with subtle woven paper grain
      float weave = 0.94 + 0.06 * sin(vLocalPos.x * 70.0) * cos(vLocalPos.z * 70.0);
      baseCol = vec3(0.76, 0.09, 0.13) * weave;
    } else if (vMatId < 7.5) {
      // 7: Velvety Pine Forest Green gift wrap
      float weave = 0.94 + 0.06 * sin((vLocalPos.x + vLocalPos.y) * 65.0);
      baseCol = vec3(0.08, 0.34, 0.16) * weave;
    } else if (vMatId < 8.5) {
      // 8: Warm Ivory / Cream Linen gift wrap
      float weave = 0.96 + 0.04 * sin(vLocalPos.x * 80.0 + vLocalPos.z * 80.0);
      baseCol = vec3(0.92, 0.85, 0.74) * weave;
    } else if (vMatId < 9.5) {
      // 9: Royal Midnight Navy gift wrap
      float weave = 0.94 + 0.06 * cos(vLocalPos.y * 75.0);
      baseCol = vec3(0.10, 0.18, 0.42) * weave;
    } else if (vMatId < 10.5) {
      // 10: Burnished Champagne Gold gift wrap
      baseCol = vec3(0.86, 0.66, 0.28);
      specPow = 36.0;
      specStr = 0.45;
    } else if (vMatId < 11.5) {
      // 11: Metallic Gold Satin Ribbon & Bow
      baseCol = vec3(0.98, 0.78, 0.28);
    } else {
      // 12: Rich Crimson Velvet-Satin Ribbon & Bow
      baseCol = vec3(0.86, 0.10, 0.16);
    }

    // Warm golden candlelight cascading down onto the gifts from the Christmas tree overhead!
    vec3 Ltree = normalize(vec3(-vWorldPos.x * 0.55, 2.4, -vWorldPos.z * 0.55));
    vec3 Htree = normalize(Ltree + V);
    float treeDiff = max(dot(N, Ltree) * 0.65 + 0.35, 0.0);
    float treeSpec = pow(max(dot(N, Htree), 0.0), specPow) * specStr;
    float baseAO = mix(0.76, 1.0, smoothstep(0.0, 0.22, vLocalPos.y));

    vec3 giftNight = baseCol * (vec3(0.14, 0.18, 0.28) * (0.45 + 0.45 * max(N.y, 0.0))
                              + vec3(1.18, 0.76, 0.30) * (treeDiff * 0.96 + 0.18 * max(N.y, 0.0))) * baseAO
                   + mix(vec3(1.0, 0.86, 0.56), baseCol * 1.4, isRibbon * 0.5) * (treeSpec * 1.15 + fresnel * 0.24 * (0.4 + 0.6 * isRibbon));

    float daySpec = pow(max(dot(N, H), 0.0), specPow) * specStr;
    vec3 giftDay = baseCol * (vec3(1.12, 1.06, 0.98) * (0.38 + 0.72 * sunDiff) + vec3(0.32, 0.40, 0.54) * (0.42 + 0.42 * max(N.y, 0.0))) * baseAO
                 + mix(vec3(1.0), baseCol * 1.25, isRibbon * 0.45) * (daySpec * 0.85 + fresnel * 0.18 * isRibbon);

    col = mix(giftNight, giftDay, _DayAmount);
  } else if (vMatId > 4.5) {
    // 5: Radiant sculpted 3D Golden Star Topper (gleaming gold in Day, luminous warm HDR bloom at Night!)
    float twinkle = 0.90 + 0.10 * sin(_Time * 3.1);
    vec3 goldAlbedo = vec3(1.00, 0.80, 0.28);
    vec3 starNight = goldAlbedo * (1.85 + 0.75 * sunDiff + 0.65 * fresnel) * twinkle + vec3(1.0, 0.94, 0.68) * spec * 1.6;
    vec3 starDay   = goldAlbedo * (0.68 + 0.88 * sunDiff + 0.35 * fresnel) + vec3(1.0, 0.94, 0.72) * spec * 1.15 + envRefl * 0.25;
    col = mix(starNight, starDay, _DayAmount);
  } else {
    vec3 baseCol;
    float metalness = 0.74;
    if (vMatId < 0.5) {
      // 0: Classic Glossy Ruby Crimson ornament
      baseCol = vec3(0.84, 0.08, 0.13);
    } else if (vMatId < 1.5) {
      // 1: Burnished Warm Gold ornament
      baseCol = vec3(0.96, 0.72, 0.22);
      metalness = 0.88;
    } else if (vMatId < 2.5) {
      // 2: Warm Copper-Amber ornament
      baseCol = vec3(0.92, 0.42, 0.14);
      metalness = 0.84;
    } else if (vMatId < 3.5) {
      // 3: Soft Pearlescent Champagne ornament
      baseCol = vec3(0.96, 0.89, 0.74);
      metalness = 0.64;
    } else {
      // 4: Gold hanger cap
      baseCol = vec3(0.90, 0.70, 0.26);
      metalness = 0.86;
    }

    // Rich warm fairy-light specular shimmer bouncing off glossy ornaments at night
    vec3 warmBounce = vec3(1.06, 0.72, 0.26) * (0.38 + 0.50 * fresnel + 0.42 * max(0.0, -N.y * 0.5 + 0.5));
    vec3 ornNight = baseCol * (0.34 + 0.46 * sunDiff + warmBounce * 0.98)
                  + mix(vec3(1.0, 0.92, 0.74), baseCol, metalness) * (spec * 1.45 + fresnel * 0.55)
                  + envRefl * (0.18 + 0.28 * fresnel);
    vec3 ornDay   = baseCol * (0.44 + 0.82 * sunDiff)
                  + mix(vec3(1.0), baseCol, metalness) * (spec * 1.25 + fresnel * 0.35)
                  + envRefl * (0.26 + 0.30 * fresnel);
    col = mix(ornNight, ornDay, _DayAmount);
  }

  float dist = distance(vWorldPos, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(0.60, 0.30, _DayAmount), 1.0);
  vec3 viewDir = normalize(vWorldPos - _CameraPosition);
  col = mix(col, getSky(viewDir), fog);

  fragColor = vec4(col * vAppear, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Winter Christmas Tree 660 Dense Warm Twinkling Candlelight Fairy Lights
// ---------------------------------------------------------------------------
export const CHRISTMAS_LIGHT_VERT = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aInstPosSize; // (x, y, z, bulbSize)
in vec4 aInstMeta;    // (stageStart, phase, colorVariant, heightFrac)

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform vec3 _CameraRight;
uniform vec3 _CameraUp;
uniform float _Time;
uniform float _WindStrength;
uniform vec4 _Seasons;
uniform float _DayAmount;

out vec2 vUV;
out float vOn;
out float vTwinkle;
out float vColorVar;

void main(void) {
  float stageStart = aInstMeta.x;
  float on = smoothstep(stageStart, stageStart + 0.12, _Seasons.w);
  if (on < 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vUV = vec2(0.0);
    vOn = 0.0;
    vTwinkle = 0.0;
    vColorVar = 0.0;
    return;
  }

  vec3 local = aInstPosSize.xyz;
  float hFactor = smoothstep(0.4, 4.8, local.y);
  float swayPhase = _Time * (1.15 + _WindStrength * 0.4) + local.x * 0.9 + local.z * 0.7;
  float sway = sin(swayPhase) * 0.055 * (0.45 + _WindStrength * 0.85) * hFactor;
  local.x += sway;
  local.z += sway * 0.45;

  vec3 centerWorld = (_World * vec4(local, 1.0)).xyz;
  float phase = aInstMeta.y;
  float colorVar = aInstMeta.z;
  float twinkle = 0.70 + 0.30 * sin(_Time * (2.0 + colorVar * 2.6) + phase);

  // Soft golden candlelight bloom halo at Night, sleek warm crisp bulb in Day
  float size = aInstPosSize.w * on * mix(1.62, 0.82, _DayAmount) * (0.90 + 0.16 * twinkle);
  vec3 worldPos = centerWorld + _CameraRight * (aCorner.x * size) + _CameraUp * (aCorner.y * size);
  gl_Position = _ViewProjection * vec4(worldPos, 1.0);

  vUV = aCorner;
  vOn = on;
  vTwinkle = twinkle;
  vColorVar = colorVar;
}
`;

export const CHRISTMAS_LIGHT_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUV;
in float vOn;
in float vTwinkle;
in float vColorVar;

uniform float _DayAmount;

layout(location = 0) out vec4 fragColor;

void main(void) {
  float r = length(vUV);
  if (r > 1.0 || vOn < 0.005) discard;

  // Classic cozy incandescent warm fairy-light palette: hearth gold, warm candlelight cream, honey amber
  vec3 bulbCol;
  if (vColorVar < 0.58) {
    bulbCol = vec3(1.00, 0.72, 0.24); // warm golden candlelight
  } else if (vColorVar < 0.86) {
    bulbCol = vec3(1.00, 0.90, 0.64); // cozy warm ivory white
  } else {
    bulbCol = vec3(1.00, 0.54, 0.18); // warm hearth honey-amber
  }

  float core = smoothstep(0.42, 0.03, r);
  float halo = exp(-r * r * 4.2);

  // Night: luminous warm HDR filament + soft golden candlelight halo (additive via premultiplied alpha=0)
  vec3 nightRGB = (bulbCol * halo * 1.25 + vec3(1.0, 0.96, 0.82) * core * 1.85) * vTwinkle * vOn;

  // Day: crisp warm sunlit glass bulb (premultiplied alpha)
  float dayAlpha = smoothstep(0.62, 0.20, r) * vOn * 0.88;
  vec3 dayRGB = mix(bulbCol * 0.96, vec3(1.0, 0.96, 0.84), core * 0.72) * (0.85 + 0.22 * vTwinkle) * dayAlpha;

  vec3 outRGB = mix(nightRGB, dayRGB, _DayAmount);
  float outA = dayAlpha * _DayAmount;
  fragColor = vec4(outRGB, outA);
}
`;



