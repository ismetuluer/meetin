import { invoke } from "@tauri-apps/api/core";
import { t, useLanguage } from "../i18n";
import "./bubble.css";
import { Icon } from "../design/Icon";

/**
 * Metin seçilince imlecin yanında beliren "+ Ekle" kabarcığı (§4.1, M3.2).
 */
export function SelectionBubbleApp() {
  useLanguage();
  return (
    <div className="bubble-stage">
      <button
        type="button"
        className="selection-bubble-btn"
        onClick={() => void invoke("accept_selection_bubble")}
      >
        <Icon name="plus" size={14} /> {t("bubble.addBtn")}
      </button>
    </div>
  );
}
