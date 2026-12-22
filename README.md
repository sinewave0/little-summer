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

- Static meshes are merged by material and shadow settings after the world is built. Dynamic clouds, water, birds, secrets, and character parts remain independent.
- The shadow camera follows the player, keeping shadow resolution concentrated where it is visible.
- World collision covers houses, trees, poles, furniture, pond, and outer boundaries.
- Postcards are rendered locally from the WebGL canvas; no image data leaves the browser.

## Fonts

DM Sans and DM Serif Display are distributed through Fontsource under the SIL Open Font License.
