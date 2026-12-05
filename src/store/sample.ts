import { DEFAULT_STYLE } from '../constants';
import type { El, SceneData } from '../types';
import { createArrow, createSolid, createText } from './factory';

/** The scene shown on first launch: a tiny system diagram. */
export function sampleScene(): SceneData {
  const s = (fill: string) => ({ ...DEFAULT_STYLE, fill });

  const clients = createSolid('platform', { x: -4, z: 2.5, w: 4, d: 3, h: 0.3, cornerRadius: 0.35 }, s('#fdf6ec'));
  const people: El[] = [];
  const colors = ['#cbbae6', '#a9c5e8', '#f3b47f', '#9fd28f'];
  let i = 0;
  for (let gx = 0; gx < 3; gx++) {
    for (let gz = 0; gz < 2; gz++) {
      people.push(
        createSolid(
          'cylinder',
          { x: -5.1 + gx * 1.1, z: 1.9 + gz * 1.2, w: 0.45, d: 0.45, h: 0.7, elevation: 0.3 },
          s(colors[i++ % colors.length]),
        ),
      );
    }
  }
  const app = createSolid(
    'box',
    { x: -0.5, z: -2.5, w: 2.4, d: 2.4, h: 1.4, cornerRadius: 0.55, label: 'App Server' },
    s('#a9c5e8'),
  );
  const db = createSolid('cylinder', { x: 4, z: 1.5, w: 2, d: 2, h: 1.6, label: 'DB' }, s('#f4b6b0'));
  const cache = createSolid(
    'box',
    { x: 4, z: -6, w: 1.8, d: 1.8, h: 0.9, cornerRadius: 0.3, label: 'Cache' },
    s('#cbbae6'),
  );

  const a1 = createArrow({
    x: 0,
    z: 0,
    points: [
      { x: clients.x, z: clients.z },
      { x: app.x, z: app.z },
    ],
    startBinding: { elementId: clients.id },
    endBinding: { elementId: app.id },
    startHead: 'arrow',
    animated: true,
  });
  const a2 = createArrow({
    x: 0,
    z: 0,
    points: [
      { x: app.x, z: app.z },
      { x: db.x, z: db.z },
    ],
    startBinding: { elementId: app.id },
    endBinding: { elementId: db.id },
    animated: true,
  });
  const a3 = createArrow({
    x: 0,
    z: 0,
    points: [
      { x: app.x, z: app.z },
      { x: cache.x, z: cache.z },
    ],
    startBinding: { elementId: app.id },
    endBinding: { elementId: cache.id },
    dashed: true,
  });

  const t1 = createText({ x: -3.2, z: 5, text: '20,000 users' }, s('#fdf6ec'));
  const t2 = createText({ x: 6.2, z: 3.4, elevation: 0.6, text: 'database' }, s('#fdf6ec'));

  const all: El[] = [clients, ...people, app, db, cache, a1, a2, a3, t1, t2];
  return { elements: Object.fromEntries(all.map((e) => [e.id, e])), order: all.map((e) => e.id) };
}
