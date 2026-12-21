import { Modal } from '@carbon/react';
import type { ReactNode } from 'react';

interface ConfirmModalProps {
  open: boolean;
  heading: string;
  label?: string;
  children: ReactNode;
  confirmText: string;
  secondaryText?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({
  open,
  heading,
  label = 'Confirmação',
  children,
  confirmText,
  secondaryText = 'Cancelar',
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  return (
    <Modal
      open={open}
      danger={danger}
      modalHeading={heading}
      modalLabel={label}
      primaryButtonText={busy ? 'Processando…' : confirmText}
      secondaryButtonText={secondaryText}
      primaryButtonDisabled={busy}
      onRequestSubmit={onConfirm}
      onRequestClose={onClose}
      size="sm"
    >
      <div className="modal-copy">{children}</div>
    </Modal>
  );
}
