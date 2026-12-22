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
import { gasApi, isGoogleAppsScript } from './gasApi';
import { mockApi } from './mockApi';

const API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_TOKEN = (import.meta.env.VITE_API_TOKEN || '').trim();
const HAS_GOOGLE_SCRIPT = isGoogleAppsScript();

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 45_000);

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      // text/plain evita o preflight de CORS, que o Apps Script não responde.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: API_TOKEN || undefined, ...payload }),
      redirect: 'follow',
      signal: controller.signal,
    });

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`A API respondeu com status ${response.status}.`);
    }

    let envelope: ApiEnvelope<T>;
    try {
      envelope = JSON.parse(text) as ApiEnvelope<T>;
    } catch {
      throw new Error('Resposta inválida da API. Verifique a implantação do Apps Script.');
    }

    if (!envelope.ok) {
      throw new Error(envelope.error || 'Erro desconhecido na API.');
    }
    return envelope.data as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('A API demorou demais para responder. Tente novamente.');
    }
    throw error instanceof Error ? error : new Error('Falha ao conectar com a API.');
  } finally {
    window.clearTimeout(timeout);
  }
}

const remoteApi: ChecklistApi = {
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

export const api: ChecklistApi = HAS_GOOGLE_SCRIPT ? gasApi : API_URL ? remoteApi : mockApi;
export const isDemoMode = !HAS_GOOGLE_SCRIPT && !API_URL;
export const apiUrl = API_URL;
