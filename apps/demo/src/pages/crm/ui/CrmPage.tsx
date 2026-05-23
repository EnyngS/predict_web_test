import type { ReactNode } from 'react';
import { Button, Group } from '@mantine/core';
import { IconHome2 } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router-dom';

import { PageLayout } from '../../../shared/ui/PageLayout';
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
          <Button
            component={Link}
            to="/crm"
            variant="light"
            size="xs"
            leftSection={<IconHome2 size={16} />}
          >
            На главную
          </Button>
        </Group>
      ) : null}

      <CrmScenarioBanner />
      {children}
    </PageLayout>
  );
};
