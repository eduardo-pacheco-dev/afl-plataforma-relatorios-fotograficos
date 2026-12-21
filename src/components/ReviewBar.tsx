import type { ChecklistItem } from '../types';

interface ReviewBarProps {
  items: ChecklistItem[];
  showLegend?: boolean;
  compact?: boolean;
}

export function ReviewBar({ items, showLegend = false, compact = false }: ReviewBarProps) {
  const total = items.length || 1;
  const approved = items.filter((item) => item.status === 'aprovado').length;
  const rejected = items.filter((item) => item.status === 'reprovado').length;
  const pending = items.length - approved - rejected;
  const reviewed = approved + rejected;

  return (
    <div className={`review-bar${compact ? ' review-bar--compact' : ''}`}>
      <div
        className="review-bar-track"
        role="img"
        aria-label={`${approved} aprovados, ${rejected} reprovados e ${pending} pendentes`}
      >
        {approved > 0 && <span className="review-bar-segment review-bar-approved" style={{ width: `${(approved / total) * 100}%` }} />}
        {rejected > 0 && <span className="review-bar-segment review-bar-rejected" style={{ width: `${(rejected / total) * 100}%` }} />}
        {pending > 0 && <span className="review-bar-segment review-bar-pending" style={{ width: `${(pending / total) * 100}%` }} />}
      </div>
      {showLegend && (
        <div className="review-bar-legend">
          <span>
            <i className="legend-dot legend-approved" /> {approved} aprovados
          </span>
          <span>
            <i className="legend-dot legend-rejected" /> {rejected} reprovados
          </span>
          <span>
            <i className="legend-dot legend-pending" /> {pending} pendentes
          </span>
          <span className="review-bar-total">
            {reviewed}/{items.length} avaliados
          </span>
        </div>
      )}
    </div>
  );
}
