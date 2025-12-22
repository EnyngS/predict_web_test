import { useMemo } from 'react';

import { BehaviorTracker } from '../model/behaviorTracker';

type Options = {
  throttleMs: number;
};

export const useBehaviorTracker = ({ throttleMs }: Options) => {
  const tracker = useMemo(() => new BehaviorTracker({ throttleMs }), [throttleMs]);

  return {
    start: () => tracker.start(),
    stop: () => tracker.stop(),
    clear: () => tracker.clear(),
    getRecentEvents: (windowMs: number) => tracker.getRecentEvents(windowMs),
    getStats: (windowMs: number) => tracker.getStats(windowMs),
  };
};
