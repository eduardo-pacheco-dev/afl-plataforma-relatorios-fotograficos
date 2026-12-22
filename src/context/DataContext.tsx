import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, isDemoMode } from '../lib/api';
import type {
  Checklist,
  ChecklistExport,
  ChecklistInput,
  ChecklistPdfExport,
  ChecklistUpdateInput,
  ChecklistXlsxExport,
  CommentInput,
  DeleteAttachmentInput,
  FieldLinkResult,
  HistoryEntry,
  ReviewInput,
  Template,
  TemplateInput,
  UploadAttachmentInput,
} from '../types';
import { useUser } from './UserContext';

interface DataContextValue {
  templates: Template[];
  checklists: Checklist[];
  history: HistoryEntry[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  demoMode: boolean;
  refreshAll: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  saveTemplate: (input: TemplateInput) => Promise<Template>;
  deleteTemplate: (id: string) => Promise<void>;
  createChecklist: (input: ChecklistInput) => Promise<Checklist>;
  updateChecklist: (input: ChecklistUpdateInput) => Promise<Checklist>;
  reviewItem: (input: ReviewInput) => Promise<Checklist>;
  updateItemComment: (input: CommentInput) => Promise<Checklist>;
  uploadAttachment: (input: UploadAttachmentInput) => Promise<Checklist>;
  deleteAttachment: (input: DeleteAttachmentInput) => Promise<Checklist>;
  exportChecklist: (id: string) => Promise<ChecklistExport>;
  exportChecklistPdf: (id: string) => Promise<ChecklistPdfExport>;
  exportChecklistXlsx: (id: string) => Promise<ChecklistXlsxExport>;
  createFieldLink: (id: string) => Promise<FieldLinkResult>;
  completeChecklist: (id: string) => Promise<Checklist>;
  reopenChecklist: (id: string) => Promise<Checklist>;
  deleteChecklist: (id: string) => Promise<void>;
  getTemplate: (id: string) => Template | undefined;
  getChecklist: (id: string) => Checklist | undefined;
}

const DataContext = createContext<DataContextValue | null>(null);

function sortTemplates(templates: Template[]): Template[] {
  return [...templates].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sortChecklists(checklists: Checklist[]): Checklist[] {
  return [...checklists].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { actor } = useUser();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [nextTemplates, nextChecklists, nextHistory] = await Promise.all([
      api.listTemplates(),
      api.listChecklists(),
      api.listHistory(),
    ]);
    setTemplates(sortTemplates(nextTemplates));
    setChecklists(sortChecklists(nextChecklists));
    setHistory(nextHistory);
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar os dados.');
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [loadAll]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const refreshHistory = useCallback(async () => {
    try {
      setHistory(await api.listHistory());
    } catch {
      // O histórico é complementar; uma falha pontual não deve derrubar a tela.
    }
  }, []);

  const saveTemplate = useCallback(
    async (input: TemplateInput) => {
      const saved = await api.saveTemplate({ ...input, actor });
      setTemplates((current) => {
        const exists = current.some((template) => template.id === saved.id);
        return sortTemplates(exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]);
      });
      void refreshHistory();
      return saved;
    },
    [actor, refreshHistory],
  );

  const deleteTemplate = useCallback(
    async (id: string) => {
      await api.deleteTemplate(id, actor);
      setTemplates((current) => current.filter((template) => template.id !== id));
      await refreshHistory();
    },
    [actor, refreshHistory],
  );

  const createChecklist = useCallback(
    async (input: ChecklistInput) => {
      const created = await api.createChecklist({ ...input, actor });
      setChecklists((current) => sortChecklists([...current, created]));
      await refreshHistory();
      return created;
    },
    [actor, refreshHistory],
  );

  const updateChecklist = useCallback(
    async (input: ChecklistUpdateInput) => {
      const updated = await api.updateChecklist({ ...input, actor });
      setChecklists((current) => sortChecklists(current.map((item) => (item.id === updated.id ? updated : item))));
      await refreshHistory();
      return updated;
    },
    [actor, refreshHistory],
  );

  const reviewItem = useCallback(
    async (input: ReviewInput) => {
      const updated = await api.reviewItem({ ...input, actor });
      setChecklists((current) => sortChecklists(current.map((item) => (item.id === updated.id ? updated : item))));
      await refreshHistory();
      return updated;
    },
    [actor, refreshHistory],
  );

  const updateItemComment = useCallback(
    async (input: CommentInput) => {
      const updated = await api.updateItemComment({ ...input, actor });
      setChecklists((current) => sortChecklists(current.map((item) => (item.id === updated.id ? updated : item))));
      await refreshHistory();
      return updated;
    },
    [actor, refreshHistory],
  );

  const uploadAttachment = useCallback(
    async (input: UploadAttachmentInput) => {
      const updated = await api.uploadAttachment({ ...input, actor });
      setChecklists((current) => sortChecklists(current.map((item) => (item.id === updated.id ? updated : item))));
      await refreshHistory();
      return updated;
    },
    [actor, refreshHistory],
  );

  const deleteAttachment = useCallback(
    async (input: DeleteAttachmentInput) => {
      const updated = await api.deleteAttachment({ ...input, actor });
      setChecklists((current) => sortChecklists(current.map((item) => (item.id === updated.id ? updated : item))));
      await refreshHistory();
      return updated;
    },
    [actor, refreshHistory],
  );

  const exportChecklist = useCallback(
    async (id: string) => {
      const result = await api.exportChecklist(id, actor);
      await refreshHistory();
      return result;
    },
    [actor, refreshHistory],
  );

  const exportChecklistPdf = useCallback(
    async (id: string) => {
      const result = await api.exportChecklistPdf(id, actor);
      await refreshHistory();
      return result;
    },
    [actor, refreshHistory],
  );

  const exportChecklistXlsx = useCallback(
    async (id: string) => {
      const result = await api.exportChecklistXlsx(id, actor);
      await refreshHistory();
      return result;
    },
    [actor, refreshHistory],
  );

  const createFieldLink = useCallback(
    async (id: string) => {
      const result = await api.createFieldLink(id, actor);
      await refreshHistory();
      return result;
    },
    [actor, refreshHistory],
  );

  const completeChecklist = useCallback(
    async (id: string) => {
      const updated = await api.completeChecklist(id, actor);
      setChecklists((current) => sortChecklists(current.map((item) => (item.id === updated.id ? updated : item))));
      await refreshHistory();
      return updated;
    },
    [actor, refreshHistory],
  );

  const reopenChecklist = useCallback(
    async (id: string) => {
      const updated = await api.reopenChecklist(id, actor);
      setChecklists((current) => sortChecklists(current.map((item) => (item.id === updated.id ? updated : item))));
      await refreshHistory();
      return updated;
    },
    [actor, refreshHistory],
  );

  const deleteChecklist = useCallback(
    async (id: string) => {
      await api.deleteChecklist(id, actor);
      setChecklists((current) => current.filter((checklist) => checklist.id !== id));
      await refreshHistory();
    },
    [actor, refreshHistory],
  );

  const getTemplate = useCallback((id: string) => templates.find((template) => template.id === id), [templates]);
  const getChecklist = useCallback((id: string) => checklists.find((checklist) => checklist.id === id), [checklists]);

  const value = useMemo<DataContextValue>(
    () => ({
      templates,
      checklists,
      history,
      loading,
      refreshing,
      error,
      demoMode: isDemoMode,
      refreshAll,
      refreshHistory,
      saveTemplate,
      deleteTemplate,
      createChecklist,
      updateChecklist,
      reviewItem,
      updateItemComment,
      uploadAttachment,
      deleteAttachment,
      exportChecklist,
      exportChecklistPdf,
      exportChecklistXlsx,
      createFieldLink,
      completeChecklist,
      reopenChecklist,
      deleteChecklist,
      getTemplate,
      getChecklist,
    }),
    [
      templates,
      checklists,
      history,
      loading,
      refreshing,
      error,
      refreshAll,
      refreshHistory,
      saveTemplate,
      deleteTemplate,
      createChecklist,
      updateChecklist,
      reviewItem,
      updateItemComment,
      uploadAttachment,
      deleteAttachment,
      exportChecklist,
      exportChecklistPdf,
      exportChecklistXlsx,
      createFieldLink,
      completeChecklist,
      reopenChecklist,
      deleteChecklist,
      getTemplate,
      getChecklist,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData precisa estar dentro de DataProvider.');
  return context;
}
