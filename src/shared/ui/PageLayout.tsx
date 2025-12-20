import type { ReactNode } from 'react';
import { Stack, Title, Text } from '@mantine/core';

type PageLayoutProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

export const PageLayout = ({ title, description, children }: PageLayoutProps) => (
  <Stack gap="md">
    <Stack gap={4}>
      <Title order={2}>{title}</Title>
      {description ? <Text c="dimmed">{description}</Text> : null}
    </Stack>
    {children}
  </Stack>
);
