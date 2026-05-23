import { NavLink, Stack } from '@mantine/core';
import { IconActivity, IconBriefcase, IconTargetArrow } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router-dom';

const links = [
  { label: 'CRM', to: '/crm', icon: IconBriefcase },
  { label: 'Диагностика', to: '/debug', icon: IconActivity },
  { label: 'Цели', to: '/debug/targets', icon: IconTargetArrow },
];

const isActivePath = (pathname: string, to: string) => {
  if (to === '/debug') {
    return pathname === '/debug';
  }

  return pathname === to || pathname.startsWith(`${to}/`);
};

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
          active={isActivePath(location.pathname, link.to)}
          leftSection={<link.icon size={16} />}
        />
      ))}
    </Stack>
  );
};

export { Sidebar };
export default Sidebar;
