import { useCallback, useEffect, useMemo, useRef } from 'react';

import { TargetRegistry, type TargetLayout } from '@diplom/predictor-core';

export const useTargetsLayout = () => {
  const registry = useMemo(() => new TargetRegistry(), []);
  const refCallbacksRef = useRef(new Map<string, (node: HTMLElement | null) => void>());

  useEffect(() => () => registry.destroy(), [registry]);

  const registerTargetRef = useCallback(
    (targetId: string) => {
      const existing = refCallbacksRef.current.get(targetId);
      if (existing) {
        return existing;
      }

      const callback = (node: HTMLElement | null) => {
        registry.setTargetNode(targetId, node);
      };
      refCallbacksRef.current.set(targetId, callback);
      return callback;
    },
    [registry],
  );

  const getLayout = useCallback((): TargetLayout[] => registry.getLayout(), [registry]);

  return {
    registerTargetRef,
    getLayout,
  };
};
