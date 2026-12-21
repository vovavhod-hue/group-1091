import { AuthScreen } from './components/AuthScreen';
import { Layout } from './components/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { AttendancePage } from './pages/AttendancePage';
import { DashboardPage } from './pages/DashboardPage';
import { GradesPage } from './pages/GradesPage';
import { HomeworkPage } from './pages/HomeworkPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { QueuePage } from './pages/QueuePage';
import { SchedulePage } from './pages/SchedulePage';
import { SettingsPage } from './pages/SettingsPage';
import { UsefulPage } from './pages/UsefulPage';

function AppShell() {
  const { currentUser, route } = useApp();

  if (!currentUser) {
    return <AuthScreen />;
  }

  return (
    <Layout>
      {route === 'dashboard' && <DashboardPage />}
      {route === 'schedule' && <SchedulePage />}
      {route === 'grades' && <GradesPage />}
      {route === 'attendance' && <AttendancePage />}
      {route === 'homework' && <HomeworkPage />}
      {route === 'queue' && <QueuePage />}
      {route === 'materials' && <MaterialsPage />}
      {route === 'useful' && <UsefulPage />}
      {route === 'settings' && <SettingsPage />}
    </Layout>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
