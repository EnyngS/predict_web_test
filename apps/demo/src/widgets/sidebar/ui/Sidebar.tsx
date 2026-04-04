import { NavLink, Stack } from '@mantine/core';
import {
  IconGridDots,
  IconHome2,
  IconPacman,
  IconSettings,
} from '@tabler/icons-react';
import { Link, useLocation } from 'react-router-dom';

const links = [
  { label: 'Home', to: '/', icon: IconHome2 },
  { label: 'Catalog', to: '/catalog', icon: IconGridDots },
  { label: 'Settings', to: '/settings', icon: IconSettings },
  { label: 'Decision Game', to: '/decision-game', icon: IconPacman },
];

export const Sidebar = () => {
  const location = useLocation();

  return (
    <Stack gap="xs" p="md">
      {links.map((link) => (
        <NavLink
          key={link.to}
          component={Link}
          to={link.to}
          label={link.label}
          active={location.pathname === link.to}
          leftSection={<link.icon size={16} />}
        />
      ))}
    </Stack>
  );
};
