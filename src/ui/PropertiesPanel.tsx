import { Copy, Group, Lock, LockOpen, Trash2, Ungroup } from 'lucide-react';
import type { ReactNode } from 'react';
import { FILLS, STROKES } from '../constants';
import { editor, useEditor } from '../store/editorStore';
import { isSolid, isSolidType, type ArrowHead, type El, type Style } from '../types';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="prop-section">
      <div className="prop-title">{title}</div>
      {children}
    </div>
  );
}

function Swatches({ colors, value, onPick }: { colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button
          key={c}
          className={`swatch ${c.toLowerCase() === value.toLowerCase() ? 'active' : ''}`}
          style={{ background: c }}
          title={c}
          onClick={() => onPick(c)}
        />
      ))}
      <label className="swatch swatch-custom" title="Custom colour">
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} />
      </label>
    </div>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  onPick,
}: {
  options: { value: T; label: ReactNode; title?: string }[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={String(o.value)} className={o.value === value ? 'active' : ''} title={o.title} onClick={() => onPick(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  format = (v) => v.toFixed(2),
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="slider">
      <span className="slider-label">
        {label}
        <span className="slider-value">{format(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={() => editor().commit()}
        onKeyUp={() => editor().commit()}
      />
    </label>
  );
}

const HEADS: { value: ArrowHead; label: string; title: string }[] = [
  { value: 'none', label: '—', title: 'None' },
  { value: 'arrow', label: '▶', title: 'Arrow' },
  { value: 'dot', label: '●', title: 'Dot' },
];

export function PropertiesPanel() {
  const selectedIds = useEditor((s) => s.selectedIds);
  const elements = useEditor((s) => s.elements);
  const tool = useEditor((s) => s.tool);
  const currentStyle = useEditor((s) => s.currentStyle);

  const selected = selectedIds.map((id) => elements[id]).filter(Boolean) as El[];
  const drawing = tool !== 'select' && tool !== 'hand';
  if (selected.length === 0 && !drawing) return null;

  const first = selected[0];
  const style: Style = first ? first.style : currentStyle;
  const types = new Set(selected.length ? selected.map((e) => e.type) : [tool]);
  const anySolid = [...types].some((t) => isSolidType(t));
  const anyArrow = types.has('arrow');
  const anyText = types.has('text');
  const hasFill = anySolid || anyText;
  const solids = selected.filter(isSolid);
  const firstSolid = solids[0];

  /** Change style on the selection (live) and remember it for new shapes. */
  const setStyle = (patch: Partial<Style>, commit = true) => {
    editor().setCurrentStyle(patch);
    if (selected.length === 0) return;
    const patches: Record<string, Partial<El>> = {};
    for (const el of selected) patches[el.id] = { style: { ...el.style, ...patch } };
    if (commit) editor().patchAndCommit(patches);
    else editor().updateElements(patches);
  };
  const setProps = (patch: Partial<El> | ((el: El) => Partial<El> | null), commit = true, filter: (el: El) => boolean = () => true) => {
    const patches: Record<string, Partial<El>> = {};
    for (const el of selected) {
      if (!filter(el)) continue;
      const p = typeof patch === 'function' ? patch(el) : patch;
      if (p) patches[el.id] = p;
    }
    if (commit) editor().patchAndCommit(patches);
    else editor().updateElements(patches);
  };

  const allLocked = selected.length > 0 && selected.every((e) => e.locked);
  const grouped = selected.some((e) => e.groupIds.length > 0);

  return (
    <div className="panel props" onKeyDown={(e) => e.stopPropagation()}>
      {hasFill && (
        <Section title="Fill">
          <Swatches colors={FILLS} value={style.fill} onPick={(fill) => setStyle({ fill })} />
        </Section>
      )}
      <Section title={anySolid ? 'Outline & text' : 'Stroke'}>
        <Swatches colors={STROKES} value={style.stroke} onPick={(stroke) => setStyle({ stroke })} />
      </Section>
      <Section title="Stroke width">
        <Segmented
          options={[
            { value: 0, label: 'none' },
            { value: 1, label: 'thin' },
            { value: 2, label: 'bold' },
            { value: 3.5, label: 'extra' },
          ]}
          value={style.strokeWidth}
          onPick={(strokeWidth) => setStyle({ strokeWidth })}
        />
      </Section>

      {firstSolid && (
        <Section title="Shape">
          <Slider label="Height" value={firstSolid.h} min={0.05} max={8} step={0.05} onChange={(h) => setProps({ h }, false, isSolid)} />
          <Slider
            label="Elevation"
            value={firstSolid.elevation}
            min={0}
            max={10}
            step={0.05}
            onChange={(elevation) => setProps({ elevation }, false, isSolid)}
          />
          {(firstSolid.type === 'box' || firstSolid.type === 'platform') && (
            <Slider
              label="Corner radius"
              value={firstSolid.cornerRadius}
              min={0}
              max={Math.max(0.05, Math.min(firstSolid.w, firstSolid.d) / 2)}
              step={0.05}
              onChange={(cornerRadius) => setProps({ cornerRadius }, false, isSolid)}
            />
          )}
          <Slider
            label="Rotation"
            value={Math.round((((firstSolid.rotation * 180) / Math.PI) % 360 + 360) % 360)}
            min={0}
            max={360}
            step={15}
            format={(v) => `${v}°`}
            onChange={(deg) => setProps({ rotation: (deg * Math.PI) / 180 }, false, isSolid)}
          />
          {solids.length === 1 && (
            <label className="text-field">
              <span>Label</span>
              <input
                value={firstSolid.label}
                placeholder="Double-click the block"
                onChange={(e) => setProps({ label: e.target.value }, false, isSolid)}
                onBlur={() => editor().commit()}
              />
            </label>
          )}
        </Section>
      )}

      {anyArrow && (
        <Section title="Arrow">
          <div className="row">
            <span className="row-label">Start</span>
            <Segmented
              options={HEADS}
              value={(selected.find((e) => e.type === 'arrow') as Extract<El, { type: 'arrow' }> | undefined)?.startHead ?? 'none'}
              onPick={(startHead) => setProps({ startHead } as Partial<El>, true, (e) => e.type === 'arrow')}
            />
          </div>
          <div className="row">
            <span className="row-label">End</span>
            <Segmented
              options={HEADS}
              value={(selected.find((e) => e.type === 'arrow') as Extract<El, { type: 'arrow' }> | undefined)?.endHead ?? 'arrow'}
              onPick={(endHead) => setProps({ endHead } as Partial<El>, true, (e) => e.type === 'arrow')}
            />
          </div>
          <div className="row toggles">
            <Toggle
              label="Dashed"
              value={selected.some((e) => e.type === 'arrow' && e.dashed)}
              onChange={(dashed) => setProps({ dashed } as Partial<El>, true, (e) => e.type === 'arrow')}
            />
            <Toggle
              label="Flow dots"
              value={selected.some((e) => e.type === 'arrow' && e.animated)}
              onChange={(animated) => setProps({ animated } as Partial<El>, true, (e) => e.type === 'arrow')}
            />
          </div>
        </Section>
      )}

      {(anyText || anySolid) && (
        <Section title="Text size">
          <Segmented
            options={[
              { value: 0.22, label: 'S' },
              { value: 0.32, label: 'M' },
              { value: 0.46, label: 'L' },
              { value: 0.7, label: 'XL' },
            ]}
            value={style.fontSize}
            onPick={(fontSize) => setStyle({ fontSize })}
          />
          {anyText && (
            <div className="row toggles">
              <Toggle
                label="Pill background"
                value={selected.some((e) => e.type === 'text' && e.pill)}
                onChange={(pill) => setProps({ pill } as Partial<El>, true, (e) => e.type === 'text')}
              />
            </div>
          )}
        </Section>
      )}

      <Section title="Opacity">
        <Slider
          label=""
          value={style.opacity}
          min={0.1}
          max={1}
          step={0.05}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(opacity) => setStyle({ opacity }, false)}
        />
      </Section>

      {selected.length > 0 && (
        <Section title="Actions">
          <div className="actions">
            <button title="Duplicate (Ctrl+D)" onClick={() => editor().duplicate(selectedIds)}>
              <Copy size={16} />
            </button>
            <button title="Delete (Del)" onClick={() => editor().deleteElements(selectedIds)}>
              <Trash2 size={16} />
            </button>
            {selected.length > 1 && (
              <button title="Group (Ctrl+G)" onClick={() => editor().group()}>
                <Group size={16} />
              </button>
            )}
            {grouped && (
              <button title="Ungroup (Ctrl+Shift+G)" onClick={() => editor().ungroup()}>
                <Ungroup size={16} />
              </button>
            )}
            <button
              title={allLocked ? 'Unlock' : 'Lock (prevents moving and resizing)'}
              className={allLocked ? 'active' : ''}
              onClick={() => setProps({ locked: !allLocked })}
            >
              {allLocked ? <Lock size={16} /> : <LockOpen size={16} />}
            </button>
          </div>
        </Section>
      )}
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
