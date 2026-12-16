import { Trash2 } from 'lucide-react';
import './delete-message-button.css';

interface DeleteMessageButtonProps {
  disabled?: boolean;
  label: string;
  onClick: () => void;
}

export function DeleteMessageButton({ disabled = false, label, onClick }: DeleteMessageButtonProps) {
  return (
    <button
      type="button"
      className="sup-delete-message"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Trash2 size={14} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}
