import { TARGET_IDS, type RawEvent, type TargetId } from './types';

const MOVE_THROTTLE_MS = 70;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const getTargetId = (event: Event): TargetId | undefined => {
  const target = (event.target as HTMLElement | null)?.closest('[data-target-id]');
  const attr = target?.getAttribute('data-target-id');
  return TARGET_IDS.includes(attr as TargetId) ? (attr as TargetId) : undefined;
};

export class BehaviorTracker {
  private events: RawEvent[] = [];

  private moveHandler?: (event: MouseEvent) => void;

  private clickHandler?: (event: MouseEvent) => void;

  private isTracking = false;

  private lastMoveTimestamp = 0;

  startTracking() {
    if (this.isTracking) return;

    this.isTracking = true;
    this.moveHandler = (event: MouseEvent) => this.handleMouseMove(event);
    this.clickHandler = (event: MouseEvent) => this.handleClick(event);

    window.addEventListener('mousemove', this.moveHandler);
    window.addEventListener('click', this.clickHandler);
  }

  stopTracking() {
    if (!this.isTracking) return;

    if (this.moveHandler) {
      window.removeEventListener('mousemove', this.moveHandler);
    }
    if (this.clickHandler) {
      window.removeEventListener('click', this.clickHandler);
    }

    this.isTracking = false;
  }

  getRecentEvents(windowMs: number): RawEvent[] {
    const now = performance.now();
    const cutoff = now - windowMs;
    this.events = this.events.filter((event) => event.t >= cutoff);
    return [...this.events];
  }

  clear() {
    this.events = [];
  }

  private handleMouseMove(event: MouseEvent) {
    const now = performance.now();
    if (now - this.lastMoveTimestamp < MOVE_THROTTLE_MS) {
      return;
    }
    this.lastMoveTimestamp = now;
    this.pushEvent(event, 'move', now);
  }

  private handleClick(event: MouseEvent) {
    this.pushEvent(event, 'click', performance.now());
  }

  private pushEvent(event: MouseEvent, type: RawEvent['type'], timestamp: number) {
    const width = window.innerWidth || 1;
    const height = window.innerHeight || 1;
    const x = clamp(event.clientX / width, 0, 1);
    const y = clamp(event.clientY / height, 0, 1);
    const targetId = getTargetId(event);

    this.events.push({
      t: timestamp,
      type,
      x,
      y,
      targetId,
    });
  }
}
