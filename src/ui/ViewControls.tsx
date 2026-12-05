import { Focus, Minus, Plus, Redo2, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { fitToContent, resetZoom, zoomBy } from '../interaction/viewActions';
import { useEditor } from '../store/editorStore';

const DIRECTIONS = ['NE', 'NW', 'SW', 'SE'];

export function ViewControls() {
  const zoom = useEditor((s) => s.camera.zoom);
  const step = useEditor((s) => s.camera.rotationStep);
  const rotateView = useEditor((s) => s.rotateView);
  const canUndo = useEditor((s) => s.history.past.length > 0 || s.history.committed.elements !== s.elements);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);

  return (
    <div className="view-controls">
      <div className="panel group">
        <button title="Zoom out (Ctrl -)" onClick={() => zoomBy(1 / 1.2)}>
          <Minus size={16} />
        </button>
        <button className="zoom-label" title="Reset zoom (Ctrl+0)" onClick={resetZoom}>
          {Math.round((zoom / 60) * 100)}%
        </button>
        <button title="Zoom in (Ctrl +)" onClick={() => zoomBy(1.2)}>
          <Plus size={16} />
        </button>
        <button title="Zoom to fit (Shift+1)" onClick={() => fitToContent()}>
          <Focus size={16} />
        </button>
      </div>
      <div className="panel group">
        <button title="Rotate view left (Q)" onClick={() => rotateView(-1)}>
          <RotateCcw size={16} />
        </button>
        <span className="compass" title="View direction">
          {DIRECTIONS[((step % 4) + 4) % 4]}
        </span>
        <button title="Rotate view right (E)" onClick={() => rotateView(1)}>
          <RotateCw size={16} />
        </button>
      </div>
      <div className="panel group">
        <button title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
          <Undo2 size={16} />
        </button>
        <button title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}>
          <Redo2 size={16} />
        </button>
      </div>
    </div>
  );
}
