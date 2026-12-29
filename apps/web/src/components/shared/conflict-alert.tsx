import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface ConflictAlertProps {
  entityLabel?: string;
  onKeepMine: () => void;
  onLoadLatest: () => void;
}

export function ConflictAlert({
  entityLabel = "doc",
  onKeepMine,
  onLoadLatest,
}: ConflictAlertProps) {
  return (
    <Alert className="rounded-none border-x-0 border-t-0">
      <AlertTitle>{`This ${entityLabel} changed somewhere else`}</AlertTitle>
      <AlertDescription>
        Keep your version and save it again, or load the latest one and lose your unsaved edits.
      </AlertDescription>
      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          type="button"
          size="sm"
          onClick={onKeepMine}
        >
          Keep mine
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onLoadLatest}
        >
          Load latest
        </Button>
      </div>
    </Alert>
  );
}
