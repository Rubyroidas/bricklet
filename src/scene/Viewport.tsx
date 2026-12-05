import { Canvas } from '@react-three/fiber';
import { useRef } from 'react';
import { THEMES } from '../constants';
import { useCanvasPointer } from '../interaction/useCanvasPointer';
import { useEditor } from '../store/editorStore';
import { useTransient } from '../store/transientStore';
import { TextEditor } from '../ui/TextEditor';
import { ElementRenderer } from './elements/ElementRenderer';
import { Ground } from './Ground';
import { IsoCamera } from './IsoCamera';
import { Marquee } from './overlays/Marquee';
import { SelectionOverlay } from './overlays/SelectionOverlay';

export function Viewport() {
  const host = useRef<HTMLDivElement>(null);
  useCanvasPointer(host);
  const background = useEditor((s) => THEMES[s.settings.theme].background);
  const cursor = useTransient((s) => s.cursor);

  return (
    <div ref={host} className="viewport" style={{ cursor }}>
      <Canvas
        orthographic
        flat
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        camera={{ position: [300, 300, 300], zoom: 60, near: 1, far: 2000 }}
      >
        <color attach="background" args={[background]} />
        <IsoCamera />
        <Ground />
        <ElementRenderer />
        <SelectionOverlay />
      </Canvas>
      <Marquee />
      <TextEditor />
    </div>
  );
}
