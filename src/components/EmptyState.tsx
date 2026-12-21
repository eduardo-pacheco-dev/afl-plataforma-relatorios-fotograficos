import { Button, Tile } from '@carbon/react';
import type { CarbonIconType } from '@carbon/icons-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: CarbonIconType;
  title: string;
  description: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <Tile className="empty-state">
      <Icon size={32} className="empty-state-icon" />
      <h2 className="empty-state-title">{title}</h2>
      <p className="empty-state-description">{description}</p>
      {actionLabel && onAction && (
        <Button kind="primary" size="md" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </Tile>
  );
}
