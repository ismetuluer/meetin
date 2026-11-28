import { useEffect, useRef } from "react";
import { t } from "../i18n";

interface UnsavedChangesDialogProps {
  saving: boolean;
  onChoose: (choice: "save" | "discard" | "stay") => void;
}

/**
 * Kaydedilmemiş değişiklik varken başka ifadeye, yeni taslağa ya da kopyaya geçilirken
 * sorulur (R4.3, otomatik kayıt kaldırıldı). Esc ve perde tıklaması "kal" demektir.
 */
export function UnsavedChangesDialog({ saving, onChoose }: UnsavedChangesDialogProps) {
  const saveRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    saveRef.current?.focus();
  }, []);

  return (
    <div
      className="modal-backdrop"
      onClick={() => onChoose("stay")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onChoose("stay");
        }
      }}
    >
      <div
        className="modal-card unsaved-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="unsaved-dialog-title"
        aria-describedby="unsaved-dialog-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="unsaved-dialog-title">{t("unsaved.title")}</h2>
        </div>
        <div className="modal-body">
          <p id="unsaved-dialog-desc" className="muted small">
            {t("unsaved.body")}
          </p>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-sm" onClick={() => onChoose("stay")}>
            {t("unsaved.stay")}
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => onChoose("discard")}
          >
            {t("unsaved.discard")}
          </button>
          <button
            ref={saveRef}
            type="button"
            className="btn btn-primary btn-sm"
            disabled={saving}
            onClick={() => onChoose("save")}
          >
            {t("unsaved.save")}
          </button>
        </div>
      </div>
    </div>
  );
}
