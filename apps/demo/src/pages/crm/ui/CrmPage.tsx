import type { ReactNode } from 'react';
import { Group } from '@mantine/core';
import { IconHome2 } from '@tabler/icons-react';
import { useLocation } from 'react-router-dom';

import { PageLayout } from '../../../shared/ui/PageLayout';
import { CrmNavButton } from './CrmNavButton';
import { CrmScenarioBanner } from './CrmScenarioBanner';

type CrmPageProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

export const CrmPage = ({ title, description, children }: CrmPageProps) => {
  const location = useLocation();
  const showHomeButton = location.pathname !== '/crm';

  return (
    <PageLayout title={title} description={description}>
      {showHomeButton ? (
        <Group>
          <CrmNavButton
            targetId="crm.nav.home"
            to="/crm"
            variant="light"
            size="xs"
            leftSection={<IconHome2 size={16} />}
            rightSection={null}
          >
            На главную CRM
          </CrmNavButton>
        </Group>
      ) : null}

      <CrmScenarioBanner />
      {children}
    </PageLayout>
  );
};
