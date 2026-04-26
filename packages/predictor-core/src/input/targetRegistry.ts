import type { RectLike, TargetLayout } from '../types';

export type TargetNode = {
  getBoundingClientRect(): RectLike;
};

type WindowLike = {
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
  innerWidth?: number;
  innerHeight?: number;
};

const getWindow = (): WindowLike | null => {
  const candidate = globalThis as { window?: WindowLike };
  return candidate.window ?? null;
};

const toRectLike = (rect: RectLike): RectLike => ({
  left: rect.left,
  right: rect.right,
  top: rect.top,
  bottom: rect.bottom,
  width: rect.width,
  height: rect.height,
});

export class TargetRegistry {
  private readonly elements = new Map<string, TargetNode>();
  private layouts: TargetLayout[] = [];
  private stopResizeTracking?: () => void;

  constructor() {
    const win = getWindow();
    if (win?.addEventListener && win?.removeEventListener) {
      const onResize = () => this.computeLayouts();
      win.addEventListener('resize', onResize);
      this.stopResizeTracking = () => win.removeEventListener?.('resize', onResize);
    }
  }

  setTargetNode(targetId: string, node: TargetNode | null) {
    if (node) {
      this.elements.set(targetId, node);
    } else {
      this.elements.delete(targetId);
    }

    this.computeLayouts();
  }

  getLayout() {
    return this.layouts.length ? this.layouts : this.computeLayouts();
  }

  clear() {
    this.elements.clear();
    this.layouts = [];
  }

  destroy() {
    this.stopResizeTracking?.();
    this.stopResizeTracking = undefined;
    this.clear();
  }

  private computeLayouts() {
    const layouts: TargetLayout[] = [];
    const win = getWindow();
    const width = win?.innerWidth || 1;
    const height = win?.innerHeight || 1;

    this.elements.forEach((element, id) => {
      const rect = element.getBoundingClientRect();
      layouts.push({
        id,
        rect: toRectLike(rect),
        centerX: rect.left / width + rect.width / (2 * width),
        centerY: rect.top / height + rect.height / (2 * height),
      });
    });

    this.layouts = layouts;
    return this.layouts;
  }
}
