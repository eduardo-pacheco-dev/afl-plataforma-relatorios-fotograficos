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
import { FieldUploadPage } from './pages/FieldUploadPage';

function readQueryValue(name: string): string {
  try {
    return (new URLSearchParams(window.location.search).get(name) || '').trim();
  } catch {
    return '';
  }
}

function readReferrerValue(name: string): string {
  try {
    const referrer = document.referrer;
    if (!referrer) return '';
    return (new URL(referrer).searchParams.get(name) || '').trim();
  } catch {
    return '';
  }
}

export default function App() {
  const boot = window.__AFL_BOOT__ || {};
  const queryFieldToken =
    (boot.campo || '').trim() ||
    readQueryValue('campo') ||
    readReferrerValue('campo');
  const queryExportToken =
    (boot.exportacao || '').trim() ||
    readQueryValue('exportacao') ||
    readReferrerValue('exportacao');

  if (queryFieldToken || queryExportToken) {
    return (
      <HashRouter>
        {queryFieldToken ? (
          <FieldUploadPage tokenOverride={queryFieldToken} />
        ) : (
          <PublicExportPage tokenOverride={queryExportToken} />
        )}
      </HashRouter>
    );
  }

  return (
    <HashRouter>
      <Routes>
        <Route path="/export/:token" element={<PublicExportPage />} />
        <Route path="/campo/:token" element={<FieldUploadPage />} />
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
