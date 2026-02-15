import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { initTracking, trackEvent } from '../model/trackingService';

export const BehaviorTrackerGate = () => {
  const location = useLocation();

  useEffect(() => {
    initTracking();

    const handleClick = (event: MouseEvent) => {
      trackEvent({
        type: 'click',
        route: location.pathname,
        x: event.clientX,
        y: event.clientY,
      });
    };

    window.addEventListener('click', handleClick);

    return () => {
      window.removeEventListener('click', handleClick);
    };
  }, [location.pathname]);

  return null;
};
