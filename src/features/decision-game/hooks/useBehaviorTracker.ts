import { useMemo } from 'react';

import { BehaviorTracker } from '../model/behaviorTracker';

type Options = {
  throttleMs: number;
  getHoveredTargetId: (clientX: number, clientY: number) => string | undefined;
};

export const useBehaviorTracker = ({ throttleMs, getHoveredTargetId }: Options) => {
  const tracker = useMemo(
    () => new BehaviorTracker({ throttleMs, getHoveredTargetId }),
    [getHoveredTargetId, throttleMs],
  );

  return {
    start: () => tracker.start(),
    stop: () => tracker.stop(),
    clear: () => tracker.clear(),
    getRecentEvents: (windowMs: number) => tracker.getRecentEvents(windowMs),
  };
};
