import { NavLink, Stack } from '@mantine/core';
import { IconGridDots, IconHome2, IconSettings } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router-dom';

const links = [
  { label: 'Главная', to: '/', icon: IconHome2 },
  { label: 'Каталог', to: '/catalog', icon: IconGridDots },
  { label: 'Настройки', to: '/settings', icon: IconSettings },
];

const Sidebar = () => {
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

export { Sidebar };
export default Sidebar;
