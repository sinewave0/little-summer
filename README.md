# Little Summer

An original, low-poly 3D exploration mini-game inspired by the mood and interaction style of Summer Afternoon. The neighborhood, character, props, sky, and secrets are generated procedurally with Three.js. Fonts are bundled locally, so the game does not need a runtime font or asset CDN.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## Production build

```sh
npm run build
npm run preview
```

The build uses relative asset paths and is written to `dist/`. Serve it with any static HTTP server; opening ES modules directly from `file://` is not supported by browsers.

## Graphics quality

The game picks a quality tier automatically from available memory, CPU cores, pointer type, and pixel density. You can override it in **About → Graphics quality**, or with a URL parameter such as `?quality=low`, `?quality=medium`, or `?quality=high`. Manual choices are saved in the browser.

| Tier | Pixel ratio | Anti-aliasing | Shadows | Notes |
| --- | --- | --- | --- | --- |
| Low | 1.0× | off | off | No backdrop blur or film grain; built for low-RAM laptops |
| Medium | 1.15× | off | 1024² PCF | Full effects, lighter shadow map |
| High | 1.5× (up to 1.75×) | on | 2048² PCF Soft | Default on capable machines |

All tiers share the same adaptive frame-rate governor: if frames run long for several seconds, the pixel ratio steps down (down to 0.65×) and then the frame cap falls from 60 to 30 FPS. Resolution only creeps back up after a long steady stretch, and upgrades lock if they trigger a slowdown. Anti-aliasing is chosen when the renderer starts, so switching to High at runtime applies anti-aliasing on the next visit.

## Controls

- **WASD / arrow keys:** walk
- **Shift:** run
- **Drag:** orbit the camera
- **Mouse wheel / two-finger pinch:** zoom
- **E / Space:** interact with a nearby secret
- **M:** toggle ambient sound
- **H:** toggle photo mode
- **P:** capture a PNG postcard while in photo mode
- **Escape:** close a panel or leave photo mode
- **Touch:** left joystick to walk, hold RUN to run, drag the right side to look

Discoveries are saved locally in your browser. Use the secret journal to reset them; resetting requires a second confirmation tap. Ambient movement honors `prefers-reduced-motion`, dialogs have keyboard focus trapping, and rendering/audio pause when the tab is hidden.

## Implementation notes

- Static meshes are merged by material and shadow settings after the world is built; source geometries are disposed after merging. Dynamic clouds, water, ripples, birds, secrets, and character parts remain independent.
- Pond ripples are a single instanced mesh and all utility wires are one line-segments mesh, keeping draw calls low.
- The shadow camera follows the player, keeping shadow resolution concentrated where it is visible. The shadow pass is skipped while the player is idle and only refreshed on a slow cadence for character and secret animation.
- The render loop is capped at 60 FPS (with a 30 FPS fallback), pauses completely while a modal is open, and stops when the tab is hidden.
- World collision covers houses, trees, poles, furniture, pond, and outer boundaries.
- The page defines interactive control buttons with proper `aria-pressed`, focus trapping, and keyboard shortcuts, and respects `prefers-reduced-motion`.
- Postcards are rendered locally from the WebGL canvas; no image data leaves the browser.

## Fonts

DM Sans and DM Serif Display are distributed through Fontsource under the SIL Open Font License.
