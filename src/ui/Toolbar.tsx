import {
  ArrowUpRight,
  Box,
  Circle,
  Cylinder,
  Hand,
  Lock,
  LockOpen,
  MousePointer2,
  Pencil,
  Pyramid,
  RectangleHorizontal,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { TOOLS } from '../constants';
import { useEditor } from '../store/editorStore';
import type { Tool } from '../types';

const ICONS: Record<Tool, LucideIcon> = {
  select: MousePointer2,
  hand: Hand,
  box: Box,
  cylinder: Cylinder,
  pyramid: Pyramid,
  sphere: Circle,
  platform: RectangleHorizontal,
  arrow: ArrowUpRight,
  text: Type,
  freehand: Pencil,
};

export function Toolbar() {
  const tool = useEditor((s) => s.tool);
  const locked = useEditor((s) => s.toolLocked);
  const setTool = useEditor((s) => s.setTool);
  const setLocked = useEditor((s) => s.setToolLocked);

  return (
    <div className="panel toolbar" role="toolbar" aria-label="Tools">
      <button
        className={`tool-btn ${locked ? 'active' : ''}`}
        title="Keep selected tool active after drawing (L)"
        aria-pressed={locked}
        onClick={() => setLocked(!locked)}
      >
        {locked ? <Lock size={16} /> : <LockOpen size={16} />}
      </button>
      <span className="toolbar-sep" />
      {TOOLS.map((t) => {
        const Icon = ICONS[t.tool];
        return (
          <button
            key={t.tool}
            className={`tool-btn ${tool === t.tool ? 'active' : ''}`}
            title={`${t.label} — ${t.key.toUpperCase()}${t.num ? ` or ${t.num}` : ''}`}
            aria-pressed={tool === t.tool}
            onClick={() => setTool(t.tool)}
          >
            <Icon size={18} strokeWidth={1.8} />
            {t.num && <span className="tool-key">{t.num}</span>}
          </button>
        );
      })}
    </div>
  );
}
