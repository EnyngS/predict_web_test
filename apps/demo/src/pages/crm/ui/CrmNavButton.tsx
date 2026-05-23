import { Button, type ButtonProps } from '@mantine/core';
import { IconArrowRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';

import type { DemoPredictorActionId } from '../../../features/predictor-runtime/model/context';
import { useCrmNavigationAction } from '../model/useCrmTargetAction';

type CrmNavButtonProps = ButtonProps & {
  targetId: DemoPredictorActionId;
  to: string;
  children: ReactNode;
};

export const CrmNavButton = ({
  targetId,
  to,
  children,
  ...buttonProps
}: CrmNavButtonProps) => {
  const action = useCrmNavigationAction(targetId, to);

  return (
    <Button
      ref={action.ref}
      onClick={action.run}
      loading={action.loading}
      rightSection={<IconArrowRight size={16} />}
      {...buttonProps}
    >
      {children}
    </Button>
  );
};
