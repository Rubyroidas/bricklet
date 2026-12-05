import { useLayoutEffect, useRef } from 'react';
import { viewParams, worldToScreen } from '../geometry/camera';
import { editor, useEditor } from '../store/editorStore';
import { isSolid, type El } from '../types';

const textOf = (el: El) => (el.type === 'text' ? el.text : isSolid(el) ? el.label : '');

/** HTML textarea placed over a block's top face or a label while its text is edited. */
export function TextEditor() {
  const editingId = useEditor((s) => s.editingId);
  const el = useEditor((s) => (s.editingId ? s.elements[s.editingId] : undefined));
  const camera = useEditor((s) => s.camera);
  const tilt = useEditor((s) => s.settings.tilt);
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus();
    t.select();
  }, [editingId]);

  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = '0px';
    t.style.height = `${t.scrollHeight}px`;
  });

  if (!el || !editingId) return null;
  const v = viewParams(camera, tilt);
  const anchor = isSolid(el)
    ? { x: el.x, y: el.elevation + (el.type === 'sphere' || el.type === 'pyramid' ? el.h + 0.35 : el.h), z: el.z }
    : { x: el.x, y: el.elevation, z: el.z };
  const p = worldToScreen(anchor, v);
  const fontPx = Math.max(10, el.style.fontSize * camera.zoom);

  const onChange = (value: string) => {
    if (el.type === 'text') editor().updateElements({ [el.id]: { text: value } });
    else if (isSolid(el)) editor().updateElements({ [el.id]: { label: value } });
  };

  return (
    <textarea
      ref={ref}
      className="text-editor"
      value={textOf(el)}
      placeholder={el.type === 'text' ? 'Type a label' : 'Block label'}
      spellCheck={false}
      style={{ left: p.x, top: p.y, fontSize: fontPx, color: el.style.stroke }}
      onChange={(e) => onChange(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
          e.preventDefault();
          editor().setEditing(null);
        }
      }}
      onBlur={() => {
        if (editor().editingId === el.id) editor().setEditing(null);
      }}
    />
  );
}
