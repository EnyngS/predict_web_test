import { MantineProvider as BaseMantineProvider } from '@mantine/core';
import type { PropsWithChildren } from 'react';

export const MantineProvider = ({ children }: PropsWithChildren) => (
  <BaseMantineProvider defaultColorScheme="light">
    {children}
  </BaseMantineProvider>
);
