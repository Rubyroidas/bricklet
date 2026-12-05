import { create } from 'zustand';

export interface ScreenRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Short-lived interaction state that is never saved or put into history. */
interface TransientState {
  marquee: ScreenRect | null;
  /** Block an arrow end would attach to if released now. */
  bindTarget: string | null;
  /** Handle under the pointer. */
  hoverHandle: string | null;
  cursor: string;
  spaceDown: boolean;
  /** Set while capturing a PNG so selection and handles are hidden. */
  exporting: boolean;
  set: (patch: Partial<Omit<TransientState, 'set'>>) => void;
}

export const useTransient = create<TransientState>()((set) => ({
  marquee: null,
  bindTarget: null,
  hoverHandle: null,
  cursor: 'default',
  spaceDown: false,
  exporting: false,
  set: (patch) => set(patch),
}));
