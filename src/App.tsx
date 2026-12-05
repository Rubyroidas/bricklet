import { CircleHelp } from 'lucide-react';
import { useEffect } from 'react';
import { useKeyboard } from './interaction/useKeyboard';
import { Viewport } from './scene/Viewport';
import { useEditor } from './store/editorStore';
import { HelpDialog } from './ui/HelpDialog';
import { MainMenu } from './ui/MainMenu';
import { PropertiesPanel } from './ui/PropertiesPanel';
import { Toolbar } from './ui/Toolbar';
import { ViewControls } from './ui/ViewControls';

function EmptyHint() {
  const empty = useEditor((s) => s.order.length === 0);
  const tool = useEditor((s) => s.tool);
  if (!empty || tool !== 'select') return null;
  return (
    <div className="empty-hint">
      <p>Pick a block from the toolbar and drag on the grid.</p>
      <p className="muted">Scroll to pan · Ctrl+scroll to zoom · Q / E to rotate</p>
    </div>
  );
}

export default function App() {
  useKeyboard();
  const theme = useEditor((s) => s.settings.theme);
  const setHelpOpen = useEditor((s) => s.setHelpOpen);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className="app">
      <Viewport />
      <div className="ui-layer">
        <div className="top-left">
          <MainMenu />
        </div>
        <div className="top-center">
          <Toolbar />
        </div>
        <div className="top-right">
          <span className="brand">Blockie</span>
          <button className="panel icon-btn" title="Keyboard shortcuts (?)" onClick={() => setHelpOpen(true)}>
            <CircleHelp size={18} />
          </button>
        </div>
        <div className="left-panel">
          <PropertiesPanel />
        </div>
        <div className="bottom-left">
          <ViewControls />
        </div>
        <EmptyHint />
      </div>
      <HelpDialog />
    </div>
  );
}
