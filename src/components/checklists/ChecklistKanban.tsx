import type { Checklist } from '../../types';
import { ChecklistCard } from './ChecklistCard';

interface ChecklistKanbanProps {
  checklists: Checklist[];
  onOpen: (checklist: Checklist) => void;
  onDelete: (checklist: Checklist) => void;
}

const COLUMNS = [
  { id: 'em_andamento' as const, label: 'Em andamento' },
  { id: 'concluido' as const, label: 'Concluídos' },
];

export function ChecklistKanban({ checklists, onOpen, onDelete }: ChecklistKanbanProps) {
  return (
    <div className="kanban-board">
      {COLUMNS.map((column) => {
        const items = checklists.filter((checklist) => checklist.status === column.id);
        return (
          <section className={`kanban-column kanban-column--${column.id}`} key={column.id}>
            <header className="kanban-column-head">
              <h2>{column.label}</h2>
              <span className="kanban-count">{items.length}</span>
            </header>

            <div className="kanban-column-body">
              {items.length === 0 ? (
                <p className="kanban-empty">Nenhum checklist neste status.</p>
              ) : (
                items.map((checklist) => (
                  <ChecklistCard
                    key={checklist.id}
                    checklist={checklist}
                    onOpen={onOpen}
                    onDelete={onDelete}
                    compact
                  />
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
