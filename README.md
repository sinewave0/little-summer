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
- **Space:** hop (tap for a small hop, hold to jump higher)
- **Drag:** orbit the camera
- **Mouse wheel / two-finger pinch:** zoom
- **E:** interact with a nearby secret
- **M:** toggle ambient sound
- **H:** toggle photo mode
- **P:** capture a PNG postcard while in photo mode
- **Escape:** close a panel or leave photo mode
- **Touch:** left joystick to walk, hold RUN to run, tap HOP to jump, drag the right side to look
- **Gamepad:** left stick walks, A hops, right stick looks, RB or RT runs

Discoveries are saved locally in your browser. Use the secret journal to reset them; resetting requires a second confirmation tap. Ambient movement honors `prefers-reduced-motion`, dialogs have keyboard focus trapping, and rendering/audio pause when the tab is hidden.

## Rendering and movement

- Static surfaces are grouped into spatial batches. Vertex colors hold the diffuse lighting. A single overhead projection bakes shadows onto the ground at load time or when the quality tier changes.
- Each character joint uses a rigid mesh. A small canvas projects the skeleton onto the ground as the character moves. The fixed lighting trades dynamic scenery shadows for lower frame cost.
- Motion uses exponential acceleration and braking, with short collision steps. Walking tops out at 6.15 units per second, running at 10.5. Actual distance traveled drives stride phase and step sounds. Jumping adds gravity, coyote time, input buffering and tap-versus-hold height on top of the same heightfield; steering is damped slightly while airborne so hops keep their momentum.
- Sound is fully synthesized with WebAudio — cicadas, a light high leaf rustle and occasional birdsong for ambience, pond-side lapping that fades in near the water, and jump and landing effects. Every ambience layer is band-limited to the upper mids and highs; there is no broadband wind or low rumble bed. Footsteps are soft, surface-aware and alternate feet; their level rises with the square of speed (a whisper when creeping, fuller at a run) and drops to silence in the air, with a matching stride bed. Menus and photo mode duck the ambience. No audio files are downloaded.
- The follow camera checks nearby obstacles before placing the camera. When the available space drops below 1.05 units, the character hides for a close view. On load it settles in from a little higher and further back, breathes with a slight hand-held sway, and eases back behind the character after a quiet spell away from manual orbiting.
- After a minute of standing still, the character falls into a bored look-around with a toe tap until you move again.
- Grass animation runs in a vertex shader, with blades bending away from the character as they pass. The flock of birds is one instanced draw with shader-driven wing flaps; pond glints, leaves and ripples use instancing. Reduced motion pauses ambient animation, camera sway and the opening reveal, and disables the sprint camera pullback.
- PNG postcards are rendered on the device. No image data leaves the browser.

## Verification

Run `npm test` to check motion across refresh rates, diagonal speed, wall sliding, camera clearance, geometry and a walking route from spawn to every discovery. These tests stub drawing commands and do not require WebGL.

For a local comparison, both builds used the High preset in the same browser. The test held W from spawn and discarded 16 warm-up frames before recording 40 frames, before adaptive resolution could change. Three paired 1920 × 1080 runs averaged 25.0 ms per frame before and 17.6 ms after, about 40 and 57 FPS respectively. Mean draw calls fell from 107 to 64. These short samples are specific to this route, machine and display.

A separate 1600 × 900 measurement wrapped the render call and a synchronous one-pixel WebGL readback with performance.now(). That sample fell from 23.1 ms to 7.6 ms. Readback forces the GPU to finish and changes frame pacing, so this measures render cost separately from gameplay FPS.

## Fonts

DM Sans and DM Serif Display are distributed through Fontsource under the SIL Open Font License.
