import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { DataProvider } from './context/DataContext';
import { NotificationProvider } from './context/NotificationContext';
import { UserProvider } from './context/UserContext';
import { ChecklistsPage } from './pages/ChecklistsPage';
import { ChecklistDetailPage } from './pages/ChecklistDetailPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { TemplateEditorPage } from './pages/TemplateEditorPage';
import { HistoryPage } from './pages/HistoryPage';
import { PublicExportPage } from './pages/PublicExportPage';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/export/:token" element={<PublicExportPage />} />
        <Route
          path="*"
          element={
            <UserProvider>
              <NotificationProvider>
                <DataProvider>
                  <AppShell>
                    <Routes>
                      <Route path="/" element={<ChecklistsPage />} />
                      <Route path="/checklists/:id" element={<ChecklistDetailPage />} />
                      <Route path="/templates" element={<TemplatesPage />} />
                      <Route path="/templates/novo" element={<TemplateEditorPage />} />
                      <Route path="/templates/:id/editar" element={<TemplateEditorPage />} />
                      <Route path="/historico" element={<HistoryPage />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </AppShell>
                </DataProvider>
              </NotificationProvider>
            </UserProvider>
          }
        />
      </Routes>
    </HashRouter>
  );
}
