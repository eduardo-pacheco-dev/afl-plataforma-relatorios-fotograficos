import { Button, Tag } from '@carbon/react';
import { ArrowRight, Time, TrashCan, User } from '@carbon/icons-react';
import type { Checklist } from '../../types';
import { ChecklistStatusTag } from '../StatusTag';
import { ReviewBar } from '../ReviewBar';
import { formatRevision, relativeTime } from '../../lib/format';

interface ChecklistCardProps {
  checklist: Checklist;
  onOpen: (checklist: Checklist) => void;
  onDelete: (checklist: Checklist) => void;
  compact?: boolean;
}

export function ChecklistCard({ checklist, onOpen, onDelete, compact = false }: ChecklistCardProps) {
  const rejected = checklist.items.filter((item) => item.status === 'reprovado').length;
  const reviewed = checklist.items.filter((item) => item.status !== 'pendente').length;
  const percent = checklist.items.length ? Math.round((reviewed / checklist.items.length) * 100) : 0;

  return (
    <article className={`checklist-card${compact ? ' checklist-card--compact' : ''}`}>
      <div className="checklist-card-top">
        <ChecklistStatusTag status={checklist.status} />
        <Tag type="blue" size="sm">
          {formatRevision(checklist.revision)}
        </Tag>
        {checklist.isMicrowave && (
          <Tag type="magenta" size="sm">
            Microwave{checklist.end ? ` · Ponta ${checklist.end}` : ''}
          </Tag>
        )}
        <Tag type="outline" size="sm">
          {checklist.templateName}
        </Tag>
      </div>

      <button type="button" className="checklist-card-title" onClick={() => onOpen(checklist)}>
        {checklist.title}
      </button>

      {checklist.client && (
        <span className="checklist-card-client">Cliente · {checklist.client}</span>
      )}

      <div className="checklist-card-ids">
        <span>
          <span className="identifier-label">AFL Code</span>
          {checklist.aflCode || '—'}
        </span>
        <span>
          <span className="identifier-label">OC</span>
          {checklist.oc || '—'}
        </span>
        <span>
          <span className="identifier-label">Site ID</span>
          {checklist.siteId || '—'}
        </span>
        <span>
          <span className="identifier-label">END ID</span>
          {checklist.endId || '—'}
        </span>
        <span>
          <span className="identifier-label">Revisão</span>
          {formatRevision(checklist.revision)}
        </span>
        {checklist.isMicrowave && (
          <>
            <span>
              <span className="identifier-label">Microwave</span>
              {checklist.end ? `Ponta ${checklist.end}` : 'Sim'}
            </span>
            <span>
              <span className="identifier-label">Chave do enlace</span>
              {checklist.linkKey || '—'}
            </span>
          </>
        )}
      </div>

      <div className="checklist-card-progress">
        <ReviewBar items={checklist.items} compact />
        <div className="checklist-card-progress-meta">
          <span>
            {reviewed}/{checklist.items.length} avaliados · {percent}%
          </span>
          {rejected > 0 && (
            <Tag type="red" size="sm">
              {rejected} reprovado{rejected > 1 ? 's' : ''}
            </Tag>
          )}
        </div>
      </div>

      <div className="checklist-card-meta">
        <span>
          <User size={14} />
          {checklist.assignee || 'Sem responsável'}
        </span>
        <span title={checklist.updatedAt}>
          <Time size={14} />
          Atualizado {relativeTime(checklist.updatedAt)}
        </span>
      </div>

      <div className="checklist-card-actions">
        <Button kind="ghost" size="sm" renderIcon={ArrowRight} onClick={() => onOpen(checklist)}>
          Abrir checklist
        </Button>
        <Button
          kind="ghost"
          size="sm"
          hasIconOnly
          renderIcon={TrashCan}
          iconDescription="Excluir checklist"
          onClick={() => onDelete(checklist)}
        />
      </div>
    </article>
  );
}
