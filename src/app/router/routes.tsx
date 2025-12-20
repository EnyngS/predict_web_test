import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Navigate, useRoutes } from 'react-router-dom';

import { Loader } from '../../shared/ui/Loader';

const HomePage = lazy(() => import('../../pages/home/ui/HomePage'));
const CatalogPage = lazy(() => import('../../pages/catalog/ui/CatalogPage'));
const SettingsPage = lazy(() => import('../../pages/settings/ui/SettingsPage'));
const DecisionGamePage = lazy(
  () => import('../../pages/decision-game/ui/DecisionGamePage'),
);

const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/catalog', element: <CatalogPage /> },
  { path: '/decision-game', element: <DecisionGamePage /> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
];

export const AppRoutes = () => {
  const element = useRoutes(routes);

  return <Suspense fallback={<Loader centered />}>{element}</Suspense>;
};
