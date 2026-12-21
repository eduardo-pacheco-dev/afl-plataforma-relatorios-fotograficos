import { Tag } from '@carbon/react';
import type { ChecklistStatus, ReviewStatus } from '../types';

const CHECKLIST_LABELS: Record<ChecklistStatus, string> = {
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
};

const REVIEW_LABELS: Record<ReviewStatus, string> = {
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
};

export function ChecklistStatusTag({ status }: { status: ChecklistStatus }) {
  return (
    <Tag type={status === 'concluido' ? 'green' : 'blue'} size="md">
      {CHECKLIST_LABELS[status]}
    </Tag>
  );
}

export function ReviewStatusTag({ status, size = 'md' }: { status: ReviewStatus; size?: 'sm' | 'md' }) {
  const type = status === 'aprovado' ? 'green' : status === 'reprovado' ? 'red' : 'gray';
  return (
    <Tag type={type} size={size}>
      {REVIEW_LABELS[status]}
    </Tag>
  );
}
