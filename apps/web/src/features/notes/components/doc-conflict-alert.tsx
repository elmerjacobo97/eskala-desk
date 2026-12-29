import { ConflictAlert } from "@/components/shared/conflict-alert";

interface DocConflictAlertProps {
  onKeepMine: () => void;
  onLoadLatest: () => void;
}

export function DocConflictAlert({ onKeepMine, onLoadLatest }: DocConflictAlertProps) {
  return (
    <ConflictAlert
      entityLabel="doc"
      onKeepMine={onKeepMine}
      onLoadLatest={onLoadLatest}
    />
  );
}
