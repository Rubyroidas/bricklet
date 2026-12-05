import { Line } from '@react-three/drei';
import { memo, useMemo } from 'react';
import { THEMES, resolveInk } from '../../constants';
import { useEditor } from '../../store/editorStore';
import type { FreehandElement } from '../../types';

export const FreehandLine = memo(function FreehandLine({ id }: { id: string }) {
  const el = useEditor((s) => s.elements[id]) as FreehandElement | undefined;
  const selected = useEditor((s) => s.selectedIds.includes(id));
  const themeName = useEditor((s) => s.settings.theme);
  const theme = THEMES[themeName];
  const pts = useMemo(
    () => (el ? el.points.map((p) => [p.x + el.x, el.elevation + 0.02, p.z + el.z] as [number, number, number]) : []),
    [el],
  );
  if (!el || pts.length < 2) return null;
  return (
    <group>
      {selected && <Line points={pts} color={theme.selection} lineWidth={el.style.strokeWidth + 6} transparent opacity={0.35} />}
      <Line
        points={pts}
        color={resolveInk(el.style.stroke, themeName)}
        lineWidth={el.style.strokeWidth}
        transparent={el.style.opacity < 1}
        opacity={el.style.opacity}
      />
    </group>
  );
});
