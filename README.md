# Little Summer

Explore Natsumachi, a fictional Japanese neighborhood on a summer afternoon. Walk under a line of lanterns, follow the stepping stones to the pond, or watch the train on the northern viaduct. All scenery, the character and the five discoveries are generated locally with Three.js. Fonts are bundled locally.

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

| Tier | Initial pixel ratio | Anti-aliasing | Ground shadow mask | Frame cap |
| --- | --- | --- | --- | --- |
| Low | 1.0 | Off | 512 × 512 | 60 |
| Medium | 1.15 | Off | 1024 × 1024 | 120 |
| High | 1.5 | On | 2048 × 2048 | 120 |

The pixel ratio is constrained by device density. Slow frames reduce the resolution first, followed by a 30 FPS fallback. The governor can try higher resolution again when frames stabilize. Anti-aliasing changes take effect on the next page load.

## Controls

- **WASD / arrow keys:** walk
- **Shift:** run
- **Space:** jump (tap for a short hop, hold to spring higher)
- **Drag:** orbit the camera
- **Mouse wheel / two-finger pinch:** zoom
- **E:** interact with a nearby secret
- **H:** toggle photo mode
- **P:** capture a PNG postcard while in photo mode
- **Escape:** close a panel or leave photo mode
- **Touch:** left joystick to walk, hold RUN to run, tap JUMP to jump, drag the right side to look
- **Gamepad:** left stick walks, A hops, right stick looks, RB or RT runs

Discoveries are saved locally in your browser. Use the secret journal to reset them; resetting requires a second confirmation tap. Ambient movement honors `prefers-reduced-motion`, dialogs have keyboard focus trapping, and rendering pauses when the tab is hidden.

## Rendering and movement

- Static surfaces are grouped into spatial batches. Vertex colors hold the diffuse lighting. A single overhead projection bakes shadows onto the ground at load time or when the quality tier changes.
- Each character joint uses a rigid mesh. A small canvas projects the skeleton onto the ground as the character moves. The fixed lighting trades dynamic scenery shadows for lower frame cost.
- Motion uses exponential acceleration and braking, with short collision steps. Walking tops out at 6.85 units per second, running at 11.6. Actual distance traveled drives stride phase. Jumping adds a snappier rise, heavier fall, coyote time, input buffering and tap-versus-hold height. The camera stays mostly on the ground so the hop reads. The contact shadow stays on the ground and shrinks in the air.
- Sound is synthesized in the browser: cicadas, wind, birds, a quiet kalimba, footsteps, a jump pop and a landing thud. There are no audio files. The speaker button mutes it, and the choice is saved locally.
- The street appears before the ground-shadow pass, and the opening camera settle is under a second. The follow camera still checks nearby obstacles before placing itself. When the available space drops below 1.05 units, the character hides for a close view, then eases back behind them after a quiet spell away from manual orbiting.
- After a minute of standing still, the character falls into a bored look-around with a toe tap until you move again.
- Grass animation runs in a vertex shader, with blades bending away from the character as they pass. The flock of birds is one instanced draw with shader-driven wing flaps; pond glints, leaves and ripples use instancing. Reduced motion pauses ambient animation, camera sway and the opening reveal, and disables the sprint camera pullback.
- PNG postcards are rendered on the device. No image data leaves the browser.

## Verification

Run `npm test` to check motion across refresh rates, diagonal speed, wall sliding, camera clearance, geometry and a walking route from spawn to every discovery. These tests stub drawing commands and do not require WebGL.

For a local comparison, both builds used the High preset in the same browser. The test held W from spawn and discarded 16 warm-up frames before recording 40 frames, before adaptive resolution could change. Three paired 1920 × 1080 runs averaged 25.0 ms per frame before and 17.6 ms after, about 40 and 57 FPS respectively. Mean draw calls fell from 107 to 64. These short samples are specific to this route, machine and display.

A separate 1600 × 900 measurement wrapped the render call and a synchronous one-pixel WebGL readback with performance.now(). That sample fell from 23.1 ms to 7.6 ms. Readback forces the GPU to finish and changes frame pacing, so this measures render cost separately from gameplay FPS.

## Fonts

DM Sans and DM Serif Display are distributed through Fontsource under the SIL Open Font License.
