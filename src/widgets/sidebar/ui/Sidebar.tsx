import { NavLink, Stack } from '@mantine/core';
import { IconPacman } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router-dom';

const links = [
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
