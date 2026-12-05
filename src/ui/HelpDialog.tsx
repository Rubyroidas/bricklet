import { X } from 'lucide-react';
import { SHORTCUTS } from '../constants';
import { useEditor } from '../store/editorStore';

export function HelpDialog() {
  const open = useEditor((s) => s.helpOpen);
  const setOpen = useEditor((s) => s.setHelpOpen);
  if (!open) return null;
  return (
    <div className="dialog-backdrop" onPointerDown={() => setOpen(false)}>
      <div className="panel dialog" role="dialog" aria-label="Keyboard shortcuts" onPointerDown={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h2>Keyboard shortcuts</h2>
          <button className="icon-btn" title="Close" onClick={() => setOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <table className="shortcuts">
          <tbody>
            {SHORTCUTS.map(([what, keys]) => (
              <tr key={what}>
                <td>{what}</td>
                <td>
                  <kbd>{keys}</kbd>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="dialog-note">Everything you draw is saved in this browser automatically.</p>
      </div>
    </div>
  );
}
