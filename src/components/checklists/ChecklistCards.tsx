import type { Checklist } from '../../types';
import { ChecklistCard } from './ChecklistCard';

interface ChecklistCardsProps {
  checklists: Checklist[];
  onOpen: (checklist: Checklist) => void;
  onDelete: (checklist: Checklist) => void;
}

export function ChecklistCards({ checklists, onOpen, onDelete }: ChecklistCardsProps) {
  return (
    <div className="checklist-card-grid">
      {checklists.map((checklist) => (
        <ChecklistCard
          key={checklist.id}
          checklist={checklist}
          onOpen={onOpen}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
