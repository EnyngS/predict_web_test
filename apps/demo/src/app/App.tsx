import { BehaviorTrackerGate } from '../features/behavior-tracking/ui/BehaviorTrackerGate';
import { DemoPredictorProvider } from '../features/predictor-runtime/model/context';
import { AppShellLayout } from '../widgets/layout/ui/AppShellLayout';
import { MantineProvider } from './providers/MantineProvider';
import { RouterProvider } from './providers/RouterProvider';
import { StoreProvider } from './providers/StoreProvider';
import { AppRoutes } from './router/routes';

export const App = () => (
  <StoreProvider>
    <MantineProvider>
      <RouterProvider>
        <DemoPredictorProvider>
          <BehaviorTrackerGate />
          <AppShellLayout>
            <AppRoutes />
          </AppShellLayout>
        </DemoPredictorProvider>
      </RouterProvider>
    </MantineProvider>
  </StoreProvider>
);
