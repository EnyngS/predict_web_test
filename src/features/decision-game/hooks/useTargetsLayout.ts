import { useCallback, useEffect, useRef } from 'react';

import type { TargetLayout } from '../model/types';

export const useTargetsLayout = () => {
  const elementsRef = useRef(new Map<string, HTMLElement>());
  const refCallbacksRef = useRef(new Map<string, (node: HTMLElement | null) => void>());
  const layoutsRef = useRef<TargetLayout[]>([]);

  const computeLayouts = useCallback(() => {
    const layouts: TargetLayout[] = [];
    const width = window.innerWidth || 1;
    const height = window.innerHeight || 1;

    elementsRef.current.forEach((el, id) => {
      const rect = el.getBoundingClientRect();
      layouts.push({
        id,
        rect,
        centerX: rect.left / width + rect.width / (2 * width),
        centerY: rect.top / height + rect.height / (2 * height),
      });
    });

    layoutsRef.current = layouts;
    return layoutsRef.current;
  }, []);

  useEffect(() => {
    const onResize = () => computeLayouts();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [computeLayouts]);

  const registerTargetRef = useCallback(
    (targetId: string) => (node: HTMLElement | null) => {
      if (node) {
        elementsRef.current.set(targetId, node);
      } else {
        elementsRef.current.delete(targetId);
      }
      computeLayouts();
    },
    [computeLayouts],
  );

  const getRegisterTargetRef = useCallback(
    (targetId: string) => {
      const existing = refCallbacksRef.current.get(targetId);
      if (existing) return existing;
      const cb = registerTargetRef(targetId);
      refCallbacksRef.current.set(targetId, cb);
      return cb;
    },
    [registerTargetRef],
  );

  const getLayout = useCallback(() => {
    return layoutsRef.current.length ? layoutsRef.current : computeLayouts();
  }, [computeLayouts]);

  return {
    registerTargetRef: getRegisterTargetRef,
    getLayout,
  };
};
