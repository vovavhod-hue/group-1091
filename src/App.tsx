import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Layout } from './components/Layout';
import { BrandMark } from './components/ui';
import { AppProvider, useApp } from './context/AppContext';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SchedulePage = lazy(() =>
  import('./pages/SchedulePage').then((m) => ({ default: m.SchedulePage }))
);
const GradesPage = lazy(() =>
  import('./pages/GradesPage').then((m) => ({ default: m.GradesPage }))
);
const AttendancePage = lazy(() =>
  import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const HomeworkPage = lazy(() =>
  import('./pages/HomeworkPage').then((m) => ({ default: m.HomeworkPage }))
);
const SessionPage = lazy(() =>
  import('./pages/SessionPage').then((m) => ({ default: m.SessionPage }))
);
const QueuePage = lazy(() =>
  import('./pages/QueuePage').then((m) => ({ default: m.QueuePage }))
);
const MaterialsPage = lazy(() =>
  import('./pages/MaterialsPage').then((m) => ({ default: m.MaterialsPage }))
);
const UsefulPage = lazy(() =>
  import('./pages/UsefulPage').then((m) => ({ default: m.UsefulPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-[#6b6b70] dark:text-[#85858b]">
      <Loader2 className="h-4 w-4 animate-spin text-[#2563eb] dark:text-[#60a5fa]" strokeWidth={1.5} />
      Загрузка...
    </div>
  );
}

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
      <Suspense fallback={<PageLoader />}>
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
      </Suspense>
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
