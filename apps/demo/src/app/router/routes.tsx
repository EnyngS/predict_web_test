import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Navigate, useRoutes } from 'react-router-dom';

import { Loader } from '../../shared/ui/Loader';

// const HomePage = lazy(() => import('../../pages/home/ui/HomePage'));
const CrmShell = lazy(() => import('../../pages/crm/ui/CrmShell'));
const CrmDashboardPage = lazy(() => import('../../pages/crm/ui/CrmDashboardPage'));
const CrmClientsPage = lazy(() => import('../../pages/crm/ui/CrmClientsPage'));
const CrmClientDetailsPage = lazy(() => import('../../pages/crm/ui/CrmClientDetailsPage'));
const CrmOrdersPage = lazy(() => import('../../pages/crm/ui/CrmOrdersPage'));
const CrmTasksPage = lazy(() => import('../../pages/crm/ui/CrmTasksPage'));
const CrmHistoryPage = lazy(() => import('../../pages/crm/ui/CrmHistoryPage'));
const CrmDocumentsPage = lazy(() => import('../../pages/crm/ui/CrmDocumentsPage'));
const CrmReportsPage = lazy(() => import('../../pages/crm/ui/CrmReportsPage'));
const DebugPage = lazy(() => import('../../pages/debug/ui/DebugPage'));
const DebugTargetsPage = lazy(() => import('../../pages/debug/ui/DebugTargetsPage'));

const routes: RouteObject[] = [
  { path: '/', element: <Navigate to="/crm" replace /> },
  // { path: '/home', element: <HomePage /> },
  {
    path: '/crm',
    element: <CrmShell />,
    children: [
      { index: true, element: <CrmDashboardPage /> },
      { path: 'clients', element: <CrmClientsPage /> },
      { path: 'clients/:clientId', element: <CrmClientDetailsPage /> },
      { path: 'clients/:clientId/orders', element: <CrmOrdersPage /> },
      { path: 'clients/:clientId/tasks', element: <CrmTasksPage /> },
      { path: 'clients/:clientId/history', element: <CrmHistoryPage /> },
      { path: 'clients/:clientId/documents', element: <CrmDocumentsPage /> },
      { path: 'orders', element: <CrmOrdersPage /> },
      { path: 'tasks', element: <CrmTasksPage /> },
      { path: 'reports', element: <CrmReportsPage /> },
    ],
  },
  { path: '/debug', element: <DebugPage /> },
  { path: '/debug/targets', element: <DebugTargetsPage /> },
  { path: '/catalog', element: <Navigate to="/debug" replace /> },
  { path: '/settings', element: <Navigate to="/debug" replace /> },
  { path: '*', element: <Navigate to="/crm" replace /> },
];

const AppRoutes = () => {
  const element = useRoutes(routes);

  return <Suspense fallback={<Loader centered />}>{element}</Suspense>;
};

export { AppRoutes };
export default AppRoutes;
