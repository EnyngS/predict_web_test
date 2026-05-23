import { Outlet } from 'react-router-dom';

import { CrmScenarioProvider } from './CrmScenarioProvider';

const CrmShell = () => (
  <CrmScenarioProvider>
    <Outlet />
  </CrmScenarioProvider>
);

export default CrmShell;
