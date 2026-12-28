import { Loader2 } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Layout } from './components/Layout';
import { BrandMark } from './components/ui';
import { AppProvider, useApp } from './context/AppContext';
import { AttendancePage } from './pages/AttendancePage';
import { DashboardPage } from './pages/DashboardPage';
import { GradesPage } from './pages/GradesPage';
import { HomeworkPage } from './pages/HomeworkPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { QueuePage } from './pages/QueuePage';
import { SchedulePage } from './pages/SchedulePage';
import { SessionPage } from './pages/SessionPage';
import { SettingsPage } from './pages/SettingsPage';
import { UsefulPage } from './pages/UsefulPage';

function AppShell() {
  const { currentUser, route, authLoading } = useApp();

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#fafafa] text-[#525252] dark:bg-[#141415] dark:text-[#a1a1a6]">
        <BrandMark className="h-10 w-10" />
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563eb] dark:text-[#60a5fa]" strokeWidth={1.5} />
          Загрузка
        </div>
      </div>
    );
  }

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
      {route === 'session' && <SessionPage />}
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
