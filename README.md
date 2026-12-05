# Blockie

An Excalidraw-style whiteboard where everything is a 3D block in an isometric scene. Draw boxes, cylinders, platforms and labels, connect them with arrows that stay attached, and rotate the view in 90° steps. It runs entirely in the browser; your drawing and settings are saved to `localStorage`.

Built with Vite, React, TypeScript, three.js and react-three-fiber.

## Getting started

```sh
npm install
npm run dev       # http://localhost:5173
npm test          # unit tests (vitest)
npm run build     # type-check and production build into dist/
```

## Using it

| Action | How |
| --- | --- |
| Tools | `V` select, `H` hand, `R` box, `O` cylinder, `G` pyramid, `S` sphere, `P` platform, `A` arrow, `T` text, `D` draw (or `1`–`9`) |
| Draw a block | Pick a block tool and drag on the grid; click to place a default size. Drawing on top of a block stacks the new one on it |
| Connect blocks | Arrow tool: drag from one block to another. Bound arrows follow when blocks move |
| Edit | Drag to move (`Alt`+drag duplicates). Corner/edge handles resize; the top handle changes height; the round handle rotates |
| Labels | Double-click a block (or press `Enter`) to label it; double-click empty ground for a free label |
| View | Scroll to pan, `Ctrl`+scroll or pinch to zoom, `Q`/`E` to rotate, `Shift+1` to fit |
| History | `Ctrl+Z` / `Ctrl+Shift+Z` |
| More | `?` shows every shortcut |

Snapping uses a half-cell grid; hold `Ctrl` while dragging to place freely. The menu (top left) has save/open as `.blockie.json`, PNG export, the example scene, and settings: dark theme, grid, snapping, auto-stacking, flow-dot animation and camera tilt.

## How it is organised

```
src/
  types.ts, constants.ts      element model, palette, defaults, shortcuts
  store/                      zustand store (persisted), undo history, pure scene operations
  geometry/                   footprints and arrow binding, bounds, isometric camera maths
  scene/                      <Canvas>, camera and lights, grid, element meshes, selection overlay
  interaction/                pointer state machine, picking, handles, keyboard, clipboard
  ui/                         toolbar, properties panel, menu, view controls, label editor
  io/                         file save/open, PNG export
```

- **World:** the ground is the XZ plane and Y is up; one grid cell is one unit. Blocks store their footprint centre, size (`w`, `d`, `h`), `elevation` and `rotation`.
- **Camera:** an orthographic camera at true isometric tilt (35.26°, adjustable). `geometry/camera.ts` holds the projection maths shared by rendering and pointer handling.
- **Arrows:** the endpoints of bound arrows are computed at render time (`geometry/bindings.ts`), so moving a block moves its arrows for free. Ends that arrive from behind a block attach to its top rim so the block doesn't hide them.
- **Persistence:** the scene, camera, current style and settings go to `localStorage` under `blockie:v1`. Writes are debounced, and corrupt or old data falls back to defaults.
