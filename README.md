# Sakura Night — WebGL2 Cherry Blossom Meadow

An interactive, zero-dependency WebGL2 spring-night scene featuring a grounded 3D cherry blossom tree, 45,000 instanced swaying grass blades, GPGPU curl-noise fluttering sakura petals, dynamic terrain particle lightmaps, and an 8-level Dual-Kawase HDR Bloom + ACES tonemapping pipeline.

## Highlights
- **3D Cherry Blossom Tree**: Sculpted branching dark-bark trunk rooted on a grassy hillock, crowned with 3,000+ instanced 5-petal sakura blossom sprigs that sway gently in the night breeze.
- **Fluttering Luminous Petals**: 32×32 triple-buffered GPGPU Verlet + 3D Simplex curl-noise simulation rendered with 3-frame motion trails and a 3-tone sakura palette (pink, soft pink, white-pink).
- **60,000 Swaying Grass Blades**: Full 360° GPU-instanced 3D grass meadow reacting to traveling spring wind waves, cursor ripple, pink canopy bounce light, and real-time petal lightmaps.
- **Day & Night Modes**: Smooth real-time transition between moonlit Spring Night (glowing sakura blossoms, stars, additive glowing petals) and sunlit Spring Day (clear cerulean sky, drifting clouds, warm sunlight, crisp sunlit petals, dappled tree shade).
- **360° Tree-Focused 3D Orbit Camera**: Smooth spring-damped 360° orbit rotation, exponential zoom in/out with terrain collision clamping, touch pinch-to-zoom, and optional auto-orbit.
- **Post-Processing**: 8-level Dual-Kawase downsample/upsample bloom pyramid, ACES filmic tonemapping, linear→sRGB conversion, subtle vignette, and triangle-noise dithering.

## Controls
- **Night / Day pill (or `T` key)**: Smoothly transition between Spring Night and Spring Day.
- **Left-click drag / Touch drag**: Orbit 360° around the cherry blossom tree.
- **Mouse wheel / Two-finger pinch**: Zoom in/out smoothly on the tree.
- **Double-click / `R` key**: Smoothly reset camera to the default hero view.
- **Move cursor (hover)**: Guide the swirling sakura petals and illuminate the grass with the warm-pink cursor lamp.
- **Hold `Space` / `Petal Rush` button**: Trigger a cherry blossom wind rush past the lens.
- **Bottom-right `Controls`**: Adjust Wind, Attraction, Curl turbulence, Petal glow, Bloom strength, Auto orbit, Cursor lamp, and render pass views (`Final`, `Petal light`, `Light bake`, `Normals`, `Specular`).

## Running Locally
Serve the project folder with any static HTTP server (required for ES modules):

```bash
python -m http.server 8765
```

Then open `http://localhost:8765` in a WebGL2-capable browser.
