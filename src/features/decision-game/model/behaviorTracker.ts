import type { RawEvent } from './types';

type BehaviorTrackerOptions = {
  throttleMs: number;
  getHoveredTargetId: (clientX: number, clientY: number) => string | undefined;
};

export class BehaviorTracker {
  private events: RawEvent[] = [];

  private moveHandler?: (event: MouseEvent) => void;

  private clickHandler?: (event: MouseEvent) => void;

  private isTracking = false;

  private lastMoveTimestamp = 0;

  private readonly options: BehaviorTrackerOptions;

  constructor(options: BehaviorTrackerOptions) {
    this.options = options;
  }

  start() {
    if (this.isTracking) return;

    this.isTracking = true;
    this.moveHandler = (event: MouseEvent) => this.handleMouseMove(event);
    this.clickHandler = (event: MouseEvent) => this.handleClick(event);

    window.addEventListener('mousemove', this.moveHandler);
    window.addEventListener('click', this.clickHandler);
  }

  stop() {
    if (!this.isTracking) return;

    if (this.moveHandler) window.removeEventListener('mousemove', this.moveHandler);
    if (this.clickHandler) window.removeEventListener('click', this.clickHandler);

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
    if (now - this.lastMoveTimestamp < this.options.throttleMs) return;
    this.lastMoveTimestamp = now;
    this.pushEvent(event, 'move', now);
  }

  private handleClick(event: MouseEvent) {
    this.pushEvent(event, 'click', performance.now());
  }

  private pushEvent(event: MouseEvent, type: RawEvent['type'], timestamp: number) {
    const width = window.innerWidth || 1;
    const height = window.innerHeight || 1;
    const x = Math.min(Math.max(event.clientX / width, 0), 1);
    const y = Math.min(Math.max(event.clientY / height, 0), 1);
    const hoveredTargetId = this.options.getHoveredTargetId(event.clientX, event.clientY);

    this.events.push({
      t: timestamp,
      type,
      x,
      y,
      hoveredTargetId,
    });
  }
}
