# Sakura Night — WebGL2 Cherry Blossom Meadow

An interactive, zero-dependency WebGL2 spring-night scene featuring a grounded 3D cherry blossom tree, 45,000 instanced swaying grass blades, GPGPU curl-noise fluttering sakura petals, dynamic terrain particle lightmaps, and an 8-level Dual-Kawase HDR Bloom + ACES tonemapping pipeline.

## Highlights
- **3D Cherry Blossom Tree**: Sculpted branching dark-bark trunk rooted on a grassy hillock, crowned with 3,000+ instanced 5-petal sakura blossom sprigs that sway gently in the night breeze.
- **Fluttering Luminous Petals**: 32×32 triple-buffered GPGPU Verlet + 3D Simplex curl-noise simulation rendered with 3-frame motion trails and a 3-tone sakura palette (pink, soft pink, white-pink).
- **45,000 Swaying Grass Blades**: GPU-instanced 3D grass blades reacting to traveling spring wind waves, cursor ripple, pink canopy bounce light, and real-time petal lightmaps.
- **Post-Processing**: 8-level Dual-Kawase downsample/upsample bloom pyramid, ACES filmic tonemapping, linear→sRGB conversion, subtle vignette, and triangle-noise dithering.

## Controls
- **Move cursor**: Guide the swirling sakura petals and illuminate the grass with the warm-pink cursor lamp.
- **Hold click / `Space`**: Trigger **Petal Rush** to sweep cherry blossoms past the lens.
- **Bottom-right `Controls`**: Adjust Wind, Attraction, Curl turbulence, Petal glow, Bloom strength, Cursor lamp, and render pass views (`Final`, `Petal light`, `Light bake`, `Normals`, `Specular`).

## Running Locally
Serve the project folder with any static HTTP server (required for ES modules):

```bash
python -m http.server 8765
```

Then open `http://localhost:8765` in a WebGL2-capable browser.
