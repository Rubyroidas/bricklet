import { CircleHelp, FileJson, Image, Menu, Moon, Sparkles, Sun, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ISO_TILT } from '../constants';
import { fitToContent } from '../interaction/viewActions';
import { exportPng } from '../io/exportPng';
import { openFromFile, saveToFile } from '../io/fileIO';
import { editor, useEditor } from '../store/editorStore';
import { sampleScene } from '../store/sample';

export function MainMenu() {
  const [open, setOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const settings = useEditor((s) => s.settings);
  const setSettings = useEditor((s) => s.setSettings);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  useEffect(() => {
    if (!open) setConfirmClear(false);
  }, [open]);

  const run = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };

  const onOpen = async () => {
    setOpen(false);
    try {
      const scene = await openFromFile();
      if (!scene) return;
      editor().replaceScene(scene);
      requestAnimationFrame(() => fitToContent());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the file');
      setTimeout(() => setError(null), 4000);
    }
  };

  return (
    <div className="main-menu" ref={root} onKeyDown={(e) => e.stopPropagation()}>
      <button className={`panel icon-btn ${open ? 'active' : ''}`} title="Menu" onClick={() => setOpen(!open)}>
        <Menu size={18} />
      </button>
      {error && <div className="panel toast">{error}</div>}
      {open && (
        <div className="panel menu-dropdown">
          <button className="menu-item" onClick={onOpen}>
            <Upload size={16} /> Open…
          </button>
          <button className="menu-item" onClick={run(saveToFile)}>
            <FileJson size={16} /> Save to file
          </button>
          <button className="menu-item" onClick={run(() => void exportPng())}>
            <Image size={16} /> Export image (PNG)
          </button>
          <button
            className="menu-item"
            onClick={run(() => {
              editor().replaceScene(sampleScene());
              requestAnimationFrame(() => fitToContent());
            })}
          >
            <Sparkles size={16} /> Load example scene
          </button>
          <button
            className={`menu-item ${confirmClear ? 'danger' : ''}`}
            onClick={() => {
              if (!confirmClear) return setConfirmClear(true);
              editor().clearScene();
              setOpen(false);
            }}
          >
            <Trash2 size={16} /> {confirmClear ? 'Click again to clear everything' : 'Clear canvas'}
          </button>
          <div className="menu-sep" />
          <div className="menu-heading">Settings</div>
          <button
            className="menu-item"
            onClick={() => setSettings({ theme: settings.theme === 'light' ? 'dark' : 'light' })}
          >
            {settings.theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            {settings.theme === 'light' ? 'Dark theme' : 'Light theme'}
          </button>
          <label className="menu-check">
            <input type="checkbox" checked={settings.showGrid} onChange={(e) => setSettings({ showGrid: e.target.checked })} />
            Show grid
          </label>
          <label className="menu-check">
            <input type="checkbox" checked={settings.snap} onChange={(e) => setSettings({ snap: e.target.checked })} />
            Snap to grid
          </label>
          <label className="menu-check">
            <input type="checkbox" checked={settings.autoStack} onChange={(e) => setSettings({ autoStack: e.target.checked })} />
            Stack blocks when dropped on others
          </label>
          <label className="menu-check">
            <input
              type="checkbox"
              checked={settings.animateArrows}
              onChange={(e) => setSettings({ animateArrows: e.target.checked })}
            />
            Animate flow dots
          </label>
          <label className="menu-slider">
            <span>
              Camera tilt <b>{Math.round(settings.tilt)}°</b>
              <button className="link-btn" onClick={() => setSettings({ tilt: ISO_TILT })}>
                isometric
              </button>
            </span>
            <input
              type="range"
              min={20}
              max={75}
              step={1}
              value={settings.tilt}
              onChange={(e) => setSettings({ tilt: Number(e.target.value) })}
            />
          </label>
          <div className="menu-sep" />
          <button className="menu-item" onClick={run(() => editor().setHelpOpen(true))}>
            <CircleHelp size={16} /> Keyboard shortcuts
          </button>
        </div>
      )}
    </div>
  );
}
