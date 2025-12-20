import { Center, Loader as MantineLoader } from '@mantine/core';
import type { LoaderProps } from '@mantine/core';

type Props = {
  size?: LoaderProps['size'];
  centered?: boolean;
};

export const Loader = ({ size = 'md', centered = false }: Props) => {
  const content = <MantineLoader size={size} />;

  if (!centered) {
    return content;
  }

  return (
    <Center style={{ minHeight: '50vh' }} mih={200}>
      {content}
    </Center>
  );
};
