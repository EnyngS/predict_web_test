import { Avatar } from '@mantine/core';
import type { AvatarProps } from '@mantine/core';

import { useAppSelector } from '../../../shared/lib/hooks/useAppSelector';
import { selectUser } from '../model/selectors';

type UserAvatarProps = AvatarProps & {
  fallbackLabel?: string;
};

export const UserAvatar = ({ fallbackLabel = 'Guest', ...props }: UserAvatarProps) => {
  const user = useAppSelector(selectUser);
  const label = user.name ?? fallbackLabel;
  const initials = label
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Avatar color="blue" radius="xl" {...props}>
      {initials || 'G'}
    </Avatar>
  );
};
