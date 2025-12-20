import { Card, SimpleGrid, Text } from '@mantine/core';

import { PageLayout } from '../../../shared/ui/PageLayout';

const CatalogPage = () => (
  <PageLayout
    title="Каталог"
    description="Здесь появятся товары или объекты, для которых будем собирать события."
  >
    <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
      {[1, 2, 3, 4, 5, 6].map((item) => (
        <Card key={item} withBorder shadow="xs">
          <Text fw={600}>Карточка #{item}</Text>
          <Text size="sm" c="dimmed">
            Заглушка контента. В будущем сюда подключатся данные и предиктор.
          </Text>
        </Card>
      ))}
    </SimpleGrid>
  </PageLayout>
);

export default CatalogPage;
