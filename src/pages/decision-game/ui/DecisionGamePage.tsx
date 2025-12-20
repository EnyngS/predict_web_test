// import { DecisionGamePanel } from '../../../features/decision-game/ui/DecisionGamePanel';
import { DecisionGamePanel } from '../../../features/decision-game/ui/DecisionGamePanel';
import { PageLayout } from '../../../shared/ui/PageLayout';

const DecisionGamePage = () => (
  <PageLayout
    title="Эксперимент: игра принятия решений"
    description="Соберите данные движения курсора, обучите простую модель в браузере и проверьте её на новых раундах."
  >
    <DecisionGamePanel />
  </PageLayout>
);

export default DecisionGamePage;
