import { GraduationCap, Loader2 } from 'lucide-react';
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
  const { currentUser, route, authLoading } = useApp();

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
          <GraduationCap className="h-6 w-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
          Загружаем портал...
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
