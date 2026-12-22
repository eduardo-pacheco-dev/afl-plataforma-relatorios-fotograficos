export type ReviewStatus = 'pendente' | 'aprovado' | 'reprovado';
export type ChecklistStatus = 'em_andamento' | 'concluido';
export type EvidenceType = 'photo' | 'video' | 'document' | 'text' | 'yesno' | 'quantity';
export type ChecklistEnd = '' | 'A' | 'B';

export interface TemplateItem {
  id: string;
  section: string;
  title: string;
  description: string;
  required: boolean;
  evidenceType: EvidenceType;
  minCount: number;
  maxCount: number;
  order: number;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
  createdAt: string;
  updatedAt: string;
  items: TemplateItem[];
}

export type AttachmentKind = 'image' | 'video' | 'file';

export interface Attachment {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  driveFileId: string;
  driveUrl: string;
  kind: AttachmentKind;
  createdAt: string;
  uploadedBy: string;
  dataUrl?: string;
  thumbnailDataUrl?: string;
}

export interface ChecklistItem {
  id: string;
  templateItemId: string;
  section: string;
  title: string;
  description: string;
  required: boolean;
  evidenceType: EvidenceType;
  minCount: number;
  maxCount: number;
  order: number;
  status: ReviewStatus;
  reason: string;
  comment: string;
  reviewedBy: string;
  reviewedAt: string;
  attachments: Attachment[];
}

export interface Checklist {
  id: string;
  templateId: string;
  templateName: string;
  title: string;
  client: string;
  aflCode: string;
  oc: string;
  siteId: string;
  assignee: string;
  notes: string;
  status: ChecklistStatus;
  revision: string;
  isMicrowave: boolean;
  end: ChecklistEnd;
  endId: string;
  linkKey: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string;
  items: ChecklistItem[];
  attachments: Attachment[];
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  entityType: 'template' | 'checklist';
  entityId: string;
  entityName: string;
  details: Record<string, unknown>;
}

export interface TemplateItemInput {
  id?: string;
  section?: string;
  title: string;
  description?: string;
  required?: boolean;
  evidenceType?: EvidenceType;
  minCount?: number;
  maxCount?: number;
  order?: number;
}

export interface TemplateInput {
  id?: string;
  name: string;
  description?: string;
  category?: string;
  items: TemplateItemInput[];
  actor?: string;
}

export interface ChecklistInput {
  templateId: string;
  title: string;
  client?: string;
  aflCode?: string;
  oc?: string;
  siteId?: string;
  assignee?: string;
  notes?: string;
  microwave?: boolean;
  end?: ChecklistEnd;
  endId?: string;
  linkKey?: string;
  actor?: string;
}

export interface ChecklistUpdateInput {
  id: string;
  title: string;
  client?: string;
  aflCode?: string;
  oc?: string;
  siteId?: string;
  assignee?: string;
  notes?: string;
  endId?: string;
  linkKey?: string;
  actor?: string;
}

export interface ReviewInput {
  checklistId: string;
  itemId: string;
  status: Exclude<ReviewStatus, 'pendente'>;
  reason?: string;
  actor?: string;
}

export interface CommentInput {
  checklistId: string;
  itemId: string;
  comment: string;
  actor?: string;
}

export interface UploadAttachmentInput {
  checklistId: string;
  itemId: string;
  fileName: string;
  mimeType: string;
  size: number;
  dataBase64: string;
  actor?: string;
}

export interface DeleteAttachmentInput {
  checklistId: string;
  itemId: string;
  attachmentId: string;
  actor?: string;
}

export interface ChecklistPdfExport {
  fileName: string;
  url: string;
  downloadUrl: string;
  size: number;
  createdAt: string;
}

export type ChecklistXlsxExport = ChecklistPdfExport;

export interface ExportPart {
  index: number;
  size: number;
  fileCount: number;
  fileName: string;
}

export interface ChecklistExport {
  fileName: string;
  url: string;
  downloadUrl: string;
  size: number;
  createdAt: string;
  attachmentCount: number;
  token: string;
  pageUrl: string;
  mode: 'zip' | 'parts';
  parts: ExportPart[];
}

export interface ExportChecklistSummary {
  title: string;
  client: string;
  aflCode: string;
  oc: string;
  siteId: string;
  templateName: string;
  assignee: string;
  revision?: string;
  isMicrowave?: boolean;
  end?: ChecklistEnd;
  endId?: string;
  linkKey?: string;
  createdAt: string;
  completedAt: string;
}

export interface ExportItemSummary {
  section: string;
  title: string;
  status: ReviewStatus;
  required: boolean;
  evidenceType?: EvidenceType;
  minCount?: number;
  maxCount?: number;
  reason: string;
  reviewedBy: string;
  reviewedAt: string;
  attachmentCount: number;
  evidenceCount?: number;
  comment: string;
}

export interface PublicExport {
  token: string;
  fileName: string;
  url: string;
  downloadUrl: string;
  size: number;
  createdAt: string;
  attachmentCount: number;
  itemCount: number;
  checklist: ExportChecklistSummary;
  items: ExportItemSummary[];
  mode: 'zip' | 'parts';
  parts: ExportPart[];
}

export interface ExportPartResult {
  index: number;
  fileName: string;
  url: string;
  downloadUrl: string;
  size: number;
}

export interface FieldLinkResult {
  token: string;
  pageUrl: string;
  createdAt?: string;
}

export interface PublicFieldChecklist {
  title: string;
  client: string;
  aflCode: string;
  oc: string;
  siteId: string;
  endId: string;
  templateName: string;
  assignee: string;
  status: ChecklistStatus;
  revision: string;
  isMicrowave: boolean;
  end: ChecklistEnd;
  linkKey: string;
  completedAt: string;
  updatedAt: string;
}

export interface PublicFieldItem {
  id: string;
  section: string;
  title: string;
  description: string;
  order: number;
  required: boolean;
  evidenceType: EvidenceType;
  minCount: number;
  maxCount: number;
  status: ReviewStatus;
  attachments: Attachment[];
}

export interface PublicFieldUpload {
  token: string;
  checklist: PublicFieldChecklist;
  items: PublicFieldItem[];
}

export interface FieldAttachmentInput {
  token: string;
  itemId: string;
  fileName: string;
  mimeType: string;
  size: number;
  dataBase64: string;
  actor?: string;
}

export interface ChecklistApi {
  readonly demoMode: boolean;
  listTemplates(): Promise<Template[]>;
  getTemplate(id: string): Promise<Template | null>;
  saveTemplate(input: TemplateInput): Promise<Template>;
  deleteTemplate(id: string, actor?: string): Promise<void>;
  listChecklists(): Promise<Checklist[]>;
  getChecklist(id: string): Promise<Checklist | null>;
  createChecklist(input: ChecklistInput): Promise<Checklist>;
  updateChecklist(input: ChecklistUpdateInput): Promise<Checklist>;
  reviewItem(input: ReviewInput): Promise<Checklist>;
  updateItemComment(input: CommentInput): Promise<Checklist>;
  uploadAttachment(input: UploadAttachmentInput): Promise<Checklist>;
  deleteAttachment(input: DeleteAttachmentInput): Promise<Checklist>;
  exportChecklist(id: string, actor?: string): Promise<ChecklistExport>;
  exportChecklistPdf(id: string, actor?: string): Promise<ChecklistPdfExport>;
  exportChecklistXlsx(id: string, actor?: string): Promise<ChecklistXlsxExport>;
  getExport(token: string): Promise<PublicExport | null>;
  getExportPart(token: string, part: number): Promise<ExportPartResult>;
  createFieldLink(id: string, actor?: string): Promise<FieldLinkResult>;
  getFieldUpload(token: string): Promise<PublicFieldUpload | null>;
  uploadFieldAttachment(input: FieldAttachmentInput): Promise<PublicFieldUpload>;
  completeChecklist(id: string, actor?: string): Promise<Checklist>;
  reopenChecklist(id: string, actor?: string): Promise<Checklist>;
  deleteChecklist(id: string, actor?: string): Promise<void>;
  listHistory(limit?: number): Promise<HistoryEntry[]>;
}
