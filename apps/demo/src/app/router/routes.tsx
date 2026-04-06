import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Navigate, useRoutes } from 'react-router-dom';

import { Loader } from '../../shared/ui/Loader';

const HomePage = lazy(() => import('../../pages/home/ui/HomePage'));
const CatalogPage = lazy(() => import('../../pages/catalog/ui/CatalogPage'));
const SettingsPage = lazy(() => import('../../pages/settings/ui/SettingsPage'));

const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/catalog', element: <CatalogPage /> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
];

const AppRoutes = () => {
  const element = useRoutes(routes);

  return <Suspense fallback={<Loader centered />}>{element}</Suspense>;
};

export { AppRoutes };
export default AppRoutes;
