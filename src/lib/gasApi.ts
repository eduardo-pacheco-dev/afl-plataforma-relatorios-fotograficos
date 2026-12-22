import type {
  Checklist,
  ChecklistApi,
  ChecklistExport,
  ChecklistInput,
  ChecklistPdfExport,
  ChecklistUpdateInput,
  ChecklistXlsxExport,
  CommentInput,
  DeleteAttachmentInput,
  ExportPartResult,
  FieldAttachmentInput,
  FieldLinkResult,
  HistoryEntry,
  PublicExport,
  PublicFieldUpload,
  ReviewInput,
  Template,
  TemplateInput,
  UploadAttachmentInput,
} from '../types';
import type { GoogleScriptApiEnvelope } from '../google-script';

function getRunner() {
  return window.google?.script?.run;
}

export function isGoogleAppsScript(): boolean {
  return Boolean(getRunner());
}

function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const runner = getRunner();
  if (!runner) {
    return Promise.reject(new Error('google.script.run não está disponível nesta página.'));
  }

  return new Promise<T>((resolve, reject) => {
    runner
      .withSuccessHandler<GoogleScriptApiEnvelope<T>>((envelope) => {
        if (!envelope || envelope.ok !== true) {
          reject(new Error(envelope?.error || 'Erro desconhecido na API do Apps Script.'));
          return;
        }
        resolve(envelope.data as T);
      })
      .withFailureHandler((error) => {
        const message =
          typeof error === 'string' ? error : error?.message || 'Falha ao chamar o Apps Script.';
        reject(new Error(message));
      })
      .apiRequest({ action, ...payload });
  });
}

export const gasApi: ChecklistApi = {
  demoMode: false,

  async listTemplates() {
    return call<Template[]>('listTemplates');
  },

  async getTemplate(id) {
    return call<Template | null>('getTemplate', { id });
  },

  async saveTemplate(input: TemplateInput) {
    return call<Template>('saveTemplate', {
      template: {
        id: input.id,
        name: input.name,
        description: input.description || '',
        category: input.category || '',
        items: input.items,
      },
      actor: input.actor,
    });
  },

  async deleteTemplate(id, actor) {
    await call('deleteTemplate', { id, actor });
  },

  async listChecklists() {
    return call<Checklist[]>('listChecklists');
  },

  async getChecklist(id) {
    return call<Checklist | null>('getChecklist', { id });
  },

  async createChecklist(input: ChecklistInput) {
    return call<Checklist>('createChecklist', { ...input });
  },

  async updateChecklist(input: ChecklistUpdateInput) {
    return call<Checklist>('updateChecklist', { ...input });
  },

  async reviewItem(input: ReviewInput) {
    return call<Checklist>('reviewItem', { ...input });
  },

  async updateItemComment(input: CommentInput) {
    return call<Checklist>('updateItemComment', { ...input });
  },

  async uploadAttachment(input: UploadAttachmentInput) {
    return call<Checklist>('uploadAttachment', { ...input });
  },

  async deleteAttachment(input: DeleteAttachmentInput) {
    return call<Checklist>('deleteAttachment', { ...input });
  },

  async exportChecklist(id, actor) {
    return call<ChecklistExport>('exportChecklist', { id, actor });
  },

  async exportChecklistPdf(id, actor) {
    return call<ChecklistPdfExport>('exportChecklistPdf', { id, actor });
  },

  async exportChecklistXlsx(id, actor) {
    return call<ChecklistXlsxExport>('exportChecklistXlsx', { id, actor });
  },

  async getExport(token) {
    return call<PublicExport | null>('getExport', { token });
  },

  async getExportPart(token, part) {
    return call<ExportPartResult>('getExportPart', { token, part });
  },

  async createFieldLink(id, actor) {
    return call<FieldLinkResult>('createFieldLink', { id, actor });
  },

  async getFieldUpload(token) {
    return call<PublicFieldUpload | null>('getFieldUpload', { token });
  },

  async uploadFieldAttachment(input: FieldAttachmentInput) {
    return call<PublicFieldUpload>('uploadFieldAttachment', { ...input });
  },

  async completeChecklist(id, actor) {
    return call<Checklist>('completeChecklist', { id, actor });
  },

  async reopenChecklist(id, actor) {
    return call<Checklist>('reopenChecklist', { id, actor });
  },

  async deleteChecklist(id, actor) {
    await call('deleteChecklist', { id, actor });
  },

  async listHistory(limit = 500) {
    return call<HistoryEntry[]>('listHistory', { limit });
  },
};
