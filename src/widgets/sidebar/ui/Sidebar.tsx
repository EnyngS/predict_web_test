import { NavLink, Stack, Title } from '@mantine/core';
import { IconHome2, IconListDetails, IconPacman, IconSettings } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router-dom';

const links = [
  // { label: 'Home', to: '/', icon: IconHome2 },
  // { label: 'Catalog', to: '/catalog', icon: IconListDetails },
  { label: 'Decision Game', to: '/decision-game', icon: IconPacman },
  // { label: 'Settings', to: '/settings', icon: IconSettings },
];

export const Sidebar = () => {
  const location = useLocation();

  return (
    <Stack gap="xs" p="md">
      {/* <Title order={5}>Navigation</Title> */}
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
