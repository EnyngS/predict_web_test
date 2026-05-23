import { Button, type ButtonProps } from '@mantine/core';
import type { ReactNode } from 'react';

import type { DemoPredictorActionId } from '../../../features/predictor-runtime/model/context';
import { useCrmTargetAction } from '../model/useCrmTargetAction';

type CrmTargetButtonProps = ButtonProps & {
  targetId: DemoPredictorActionId;
  children: ReactNode;
  onComplete?: () => void | Promise<void>;
};

export const CrmTargetButton = ({
  targetId,
  children,
  onComplete,
  ...buttonProps
}: CrmTargetButtonProps) => {
  const action = useCrmTargetAction(targetId, { onComplete });

  return (
    <Button
      ref={action.ref}
      onClick={action.run}
      loading={action.loading}
      {...buttonProps}
    >
      {children}
    </Button>
  );
};
