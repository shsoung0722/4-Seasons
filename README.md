# Four Seasons Meadow — WebGL2

An interactive, zero-dependency WebGL2 four-season meadow scene featuring smooth real-time morphing across **Spring, Summer, Autumn, and Winter** in both **Day and Night** (8 atmospheric worlds), a grounded 3D branching tree with 5,800 instanced seasonal foliage sprigs, 60,000 swaying grass blades that transition into a sparkling winter snowfield, GPGPU curl-noise particles, dynamic terrain lightmaps, and an 8-level Dual-Kawase HDR Bloom + ACES tonemapping pipeline.

## Four Seasons × Day & Night
- **Spring**: 5-petal sakura blossom crown, fluttering pink/pastel/white-pink petals, lush spring green meadow.
- **Summer**: Fuller deep-emerald broadleaf foliage, drifting green leaves (paired with glowing warm-chartreuse fireflies on Summer nights), tall vibrant grass, vivid azure sky.
- **Autumn**: Blazing crimson, orange, and gold 5-point maple crown, tumbling maple leaf particles, golden autumn grass carpeted with fallen leaves, warm golden-hour sunset sky & harvest moon.
- **Winter**: Bare sculpted branches piled with glistening snow, gently descending 6-point snowflakes, sparkling powdery snowfield, arctic starry sky with a delicate winter-night aurora veil.

## Controls
- **Bottom-left Season pill (or `1`–`4` keys)**: Smoothly morph between Spring, Summer, Autumn, and Winter with a seasonal transition breeze.
- **Bottom-right Night / Day pill (or `T` key)**: Smoothly crossfade between Night and Day.
- **Left-click drag / Touch drag**: Orbit 360° around the tree.
- **Mouse wheel / Two-finger pinch**: Zoom in/out smoothly on the tree.
- **Double-click / `R` key**: Reset camera to the default hero view.
- **Move cursor (hover)**: Guide particles and illuminate the ground with the seasonal cursor lamp.
- **Hold `Space` / `Wind Rush`**: Trigger a burst of wind sweeping leaves, petals, or snow past the lens.
- **Bottom-right `Controls`**: Adjust Wind, Attraction, Curl turbulence, Particle glow, Bloom strength, Auto seasons, Auto orbit, Cursor lamp, and render pass views.

## Running Locally
Serve the project folder with any static HTTP server (required for ES modules):

```bash
python -m http.server 8765
```

Then open `http://localhost:8765` in a WebGL2-capable browser.
