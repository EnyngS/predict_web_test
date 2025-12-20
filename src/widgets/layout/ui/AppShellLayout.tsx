import type { PropsWithChildren } from 'react';
import { AppShell, Container } from '@mantine/core';

import { Header } from '../../header/ui/Header';
import { Sidebar } from '../../sidebar/ui/Sidebar';

export const AppShellLayout = ({ children }: PropsWithChildren) => (
  <AppShell
    padding="md"
    header={{ height: 60 }}
    navbar={{ width: 240, breakpoint: 'sm' }}
  >
    <AppShell.Header>
      <Container size="xl" h="100%" py="xs">
        <Header />
      </Container>
    </AppShell.Header>

    <AppShell.Navbar>
      <Sidebar />
    </AppShell.Navbar>

    <AppShell.Main>
      <Container size="xl" py="md">
        {children}
      </Container>
    </AppShell.Main>
  </AppShell>
);
