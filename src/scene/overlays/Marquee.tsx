import { useTransient } from '../../store/transientStore';

export function Marquee() {
  const m = useTransient((s) => s.marquee);
  if (!m) return null;
  const left = Math.min(m.x0, m.x1);
  const top = Math.min(m.y0, m.y1);
  return (
    <div
      className="marquee"
      style={{ left, top, width: Math.abs(m.x1 - m.x0), height: Math.abs(m.y1 - m.y0) }}
    />
  );
}
