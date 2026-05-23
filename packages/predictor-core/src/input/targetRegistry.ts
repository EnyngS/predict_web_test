import type { RectLike, TargetLayout } from '../types';

export type TargetNode = {
  getBoundingClientRect(): RectLike;
};

type WindowLike = {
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

const isVisibleInViewport = (
  rect: RectLike,
  viewportWidth: number,
  viewportHeight: number,
) =>
  rect.width > 0 &&
  rect.height > 0 &&
  rect.right >= 0 &&
  rect.bottom >= 0 &&
  rect.left <= viewportWidth &&
  rect.top <= viewportHeight;

export class TargetRegistry {
  private readonly elements = new Map<string, TargetNode>();
  private layouts: TargetLayout[] = [];

  setTargetNode(targetId: string, node: TargetNode | null) {
    if (node) {
      this.elements.set(targetId, node);
    } else {
      this.elements.delete(targetId);
    }

    this.computeLayouts();
  }

  getLayout() {
    return this.computeLayouts();
  }

  clear() {
    this.elements.clear();
    this.layouts = [];
  }

  destroy() {
    this.clear();
  }

  private computeLayouts() {
    const layouts: TargetLayout[] = [];
    const win = getWindow();
    const width = win?.innerWidth || 1;
    const height = win?.innerHeight || 1;
    const canFilterViewport = Boolean(win?.innerWidth && win.innerHeight);

    this.elements.forEach((element, id) => {
      const rect = element.getBoundingClientRect();
      if (canFilterViewport && !isVisibleInViewport(rect, width, height)) {
        return;
      }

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
