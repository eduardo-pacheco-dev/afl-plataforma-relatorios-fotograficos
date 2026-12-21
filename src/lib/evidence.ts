import type { Attachment, AttachmentKind, ChecklistItem, EvidenceType, TemplateItem } from '../types';

export interface EvidenceTypeInfo {
  value: EvidenceType;
  label: string;
  singular: string;
  plural: string;
  attachmentKind: AttachmentKind | null;
  description: string;
}

export const EVIDENCE_TYPES: EvidenceTypeInfo[] = [
  {
    value: 'photo',
    label: 'Foto',
    singular: 'foto',
    plural: 'fotos',
    attachmentKind: 'image',
    description: 'Anexos de imagem.',
  },
  {
    value: 'video',
    label: 'Vídeo',
    singular: 'vídeo',
    plural: 'vídeos',
    attachmentKind: 'video',
    description: 'Anexos de vídeo.',
  },
  {
    value: 'document',
    label: 'Documento',
    singular: 'documento',
    plural: 'documentos',
    attachmentKind: 'file',
    description: 'Arquivos e documentos que não sejam fotos nem vídeos.',
  },
  {
    value: 'text',
    label: 'Texto',
    singular: 'caractere',
    plural: 'caracteres',
    attachmentKind: null,
    description: 'Evidência escrita no campo de texto do item.',
  },
  {
    value: 'yesno',
    label: 'Sim ou Não',
    singular: 'resposta',
    plural: 'respostas',
    attachmentKind: null,
    description: 'Resposta Sim ou Não registrada no item.',
  },
  {
    value: 'quantity',
    label: 'Quantidade',
    singular: 'quantidade',
    plural: 'quantidades',
    attachmentKind: null,
    description: 'Valor numérico de quantidade informado no item.',
  },
];

const EVIDENCE_TYPE_MAP = new Map(EVIDENCE_TYPES.map((info) => [info.value, info]));

export function normalizeEvidenceType(value: unknown): EvidenceType {
  return typeof value === 'string' && EVIDENCE_TYPE_MAP.has(value as EvidenceType)
    ? (value as EvidenceType)
    : 'photo';
}

export function getEvidenceTypeInfo(type: EvidenceType | undefined): EvidenceTypeInfo {
  return EVIDENCE_TYPE_MAP.get(normalizeEvidenceType(type)) ?? EVIDENCE_TYPES[0];
}

export function evidenceUnit(type: EvidenceType | undefined, count: number): string {
  const info = getEvidenceTypeInfo(type);
  return count === 1 ? info.singular : info.plural;
}

export function evidenceAttachmentKind(type: EvidenceType | undefined): AttachmentKind | null {
  return getEvidenceTypeInfo(type).attachmentKind;
}

export function countEvidenceAttachments(
  attachments: Attachment[] | undefined,
  type: EvidenceType | undefined,
): number {
  const kind = evidenceAttachmentKind(type);
  if (!kind) return 0;
  return (attachments || []).filter((attachment) => attachment.kind === kind).length;
}

export function normalizeYesNoAnswer(value: string | undefined): '' | 'sim' | 'nao' {
  const normalized = (value || '').trim().toLowerCase();
  if (normalized === 'sim' || normalized === 's' || normalized === 'yes' || normalized === 'true') {
    return 'sim';
  }
  if (normalized === 'nao' || normalized === 'não' || normalized === 'n' || normalized === 'no' || normalized === 'false') {
    return 'nao';
  }
  return '';
}

export function yesNoAnswerLabel(value: string | undefined): string {
  const answer = normalizeYesNoAnswer(value);
  if (answer === 'sim') return 'Sim';
  if (answer === 'nao') return 'Não';
  return 'Sem resposta';
}

export interface QuantityValue {
  valid: boolean;
  value: string;
  number: number | null;
}

export function normalizeQuantity(value: string | undefined): QuantityValue {
  const trimmed = (value || '').trim();
  if (!trimmed) return { valid: true, value: '', number: null };
  const normalized = trimmed.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return { valid: false, value: '', number: null };
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { valid: false, value: '', number: null };
  }
  return { valid: true, value: String(parsed), number: parsed };
}

export function itemEvidenceCount(
  item: Pick<ChecklistItem, 'evidenceType' | 'attachments' | 'comment'>,
): number {
  const type = normalizeEvidenceType(item.evidenceType);
  if (type === 'text') return (item.comment || '').trim().length;
  if (type === 'yesno') return normalizeYesNoAnswer(item.comment) ? 1 : 0;
  if (type === 'quantity') return normalizeQuantity(item.comment).number ?? 0;
  return countEvidenceAttachments(item.attachments, type);
}

export function evidenceLimitText(type: EvidenceType | undefined, min: number, max: number): string {
  const info = getEvidenceTypeInfo(type);
  if (normalizeEvidenceType(type) === 'quantity') {
    const parts: string[] = [];
    if (min > 0) parts.push(`mín. ${min}`);
    if (max > 0) parts.push(`máx. ${max}`);
    return parts.join(' · ');
  }
  const parts: string[] = [];
  if (min > 0) parts.push(`mín. ${min} ${min === 1 ? info.singular : info.plural}`);
  if (max > 0) parts.push(`máx. ${max} ${max === 1 ? info.singular : info.plural}`);
  return parts.join(' · ');
}

export function evidenceRequirementError(
  item: Pick<ChecklistItem, 'evidenceType' | 'minCount' | 'maxCount' | 'attachments' | 'comment' | 'title'>,
  action: 'aprovar' | 'concluir',
): string | null {
  const type = normalizeEvidenceType(item.evidenceType);
  const info = getEvidenceTypeInfo(type);
  const min = item.minCount ?? 0;
  const max = item.maxCount ?? 0;
  const count = itemEvidenceCount(item);
  const suffix = action === 'aprovar' ? 'para ser aprovado.' : 'para a conclusão do checklist.';
  const prefix = action === 'aprovar' ? 'Este item' : `O item "${item.title}"`;

  if (type === 'yesno' && count === 0) {
    return `${prefix} exige uma resposta Sim ou Não ${suffix}`;
  }
  if (type === 'quantity') {
    const quantity = normalizeQuantity(item.comment);
    if (quantity.number === null) {
      return `${prefix} exige uma quantidade ${suffix}`;
    }
    if (min > 0 && quantity.number < min) {
      return `${prefix} exige uma quantidade mínima de ${min} ${suffix}`;
    }
    if (max > 0 && quantity.number > max) {
      return `${prefix} permite uma quantidade máxima de ${max} ${suffix}`;
    }
    return null;
  }
  if (min > 0 && count < min) {
    return `${prefix} exige no mínimo ${min} ${min === 1 ? info.singular : info.plural} ${suffix}`;
  }
  if (type === 'text' && max > 0 && count > max) {
    return `${prefix} permite no máximo ${max} ${max === 1 ? info.singular : info.plural} ${suffix}`;
  }
  return null;
}

export function templateItemEvidenceError(
  item: Pick<TemplateItem, 'evidenceType' | 'minCount' | 'maxCount' | 'title'>,
): string | null {
  if (normalizeEvidenceType(item.evidenceType) === 'yesno') return null;
  if (item.maxCount > 0 && item.minCount > item.maxCount) {
    return `No item "${item.title}", a quantidade mínima não pode ser maior que a máxima.`;
  }
  return null;
}
