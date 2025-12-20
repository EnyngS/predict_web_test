type TrackEventPayload = {
  type: 'click' | 'move';
  route: string;
  x?: number;
  y?: number;
};

export const initTracking = () => {
  // Заглушка для инициализации будущей системы трекинга поведения
  console.log('init tracking');
};

export const trackEvent = (event: TrackEventPayload) => {
  // Заглушка для отправки событий в предиктор
  console.log('track event', event);
};
