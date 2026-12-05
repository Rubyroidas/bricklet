import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.DEV) {
  // Handy for poking at the editor from the browser console during development.
  void Promise.all([import('./store/editorStore'), import('./interaction/picking'), import('./scene/threeBridge')]).then(
    ([{ useEditor }, picking, { three }]) => {
      Object.assign(window, { blockie: useEditor, blockieDebug: { ...picking, three } });
    },
  );
}
