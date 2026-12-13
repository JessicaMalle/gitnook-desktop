import { useEffect, useRef, useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import type { PlannedCommit } from "../types";

interface CommitPreviewModalProps {
  open: boolean;
  modelUsed: string;
  commits: PlannedCommit[];
  onClose: () => void;
  onConfirm: (commits: PlannedCommit[]) => void;
}

export function CommitPreviewModal({
  open,
  modelUsed,
  commits,
  onClose,
  onConfirm,
}: CommitPreviewModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [edited, setEdited] = useState<PlannedCommit[]>(commits);

  useEffect(() => {
    setEdited(commits);
  }, [commits, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog ref={dialogRef} closedby="any" aria-labelledby="preview-title" onClose={onClose}>
      <div className="dialog-header">
        <h1 id="preview-title">
          <Sparkles size={17} style={{ color: "var(--accent)" }} />
          Aperçu du plan de commit ({edited.length})
        </h1>
        <button type="button" className="icon-btn-sm" aria-label="Fermer" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="dialog-body scroller">
        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          Modèle utilisé : <strong>{modelUsed}</strong>
        </div>

        {edited.map((item, idx) => (
          <div key={idx} className="plan-card">
            <input
              type="text"
              className="text-input"
              value={item.message}
              onChange={(e) => {
                const next = [...edited];
                next[idx] = { ...item, message: e.target.value };
                setEdited(next);
              }}
            />
            <div className="plan-files">
              {item.files.map((f) => (
                <span key={f} className="plan-file-chip">
                  {f}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn-secondary" onClick={onClose}>
          Annuler
        </button>
        <button type="button" className="btn-primary" onClick={() => onConfirm(edited)}>
          <Check size={15} />
          Créer {edited.length > 1 ? `les ${edited.length} commits` : "le commit"}
        </button>
      </div>
    </dialog>
  );
}
