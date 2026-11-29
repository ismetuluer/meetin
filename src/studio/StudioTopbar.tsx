import type { Dispatch, SetStateAction } from "react";
import { t } from "../i18n";
import { KbdGroup } from "../design/Kbd";
import { MeetinSheep } from "../mascot/MeetinSheep";
import { Toggle } from "../design/Toggle";
import type { PageMode } from "./studioHelpers";
import type { EngineStatus } from "./types";
import { Icon } from "../design/Icon";
import { EngineIndicator } from "./EngineIndicator";

interface StudioTopbarProps {
  pageMode: PageMode;
  status: EngineStatus | null;
  showMoreMenu: boolean;
  setShowMoreMenu: Dispatch<SetStateAction<boolean>>;
  setPageMode: Dispatch<SetStateAction<PageMode>>;
  setShowPalette: Dispatch<SetStateAction<boolean>>;
  setShowBulkModal: Dispatch<SetStateAction<boolean>>;
  /** Tek "İçe aktar…" (R4.4): dosya seçilir, biçim uzantıdan anlaşılır */
  onOpenImport: () => void;
  onTogglePause: () => Promise<void>;
  onNewFromClipboard: () => Promise<void>;
  onOpenLibraryExport: () => void;
}

/** Üst çubuk: maskot, motor durumu, komut paleti ve "daha fazla" menüsü. */
export function StudioTopbar({
  pageMode,
  status,
  showMoreMenu,
  setShowMoreMenu,
  setPageMode,
  setShowPalette,
  setShowBulkModal,
  onOpenImport,
  onTogglePause,
  onNewFromClipboard,
  onOpenLibraryExport,
}: StudioTopbarProps) {
  return (
    <header className="fluent-topbar">
      <div className="topbar-left">
        <MeetinSheep anim="idle" size={26} />
        <span className="topbar-brand">{t("app.name")}</span>
        {pageMode === "settings" && (
          <span className="topbar-sub">{t("studio.settingsBtn")}</span>
        )}
        {pageMode === "help" && (
          <span className="topbar-sub">{t("studio.helpBtn")}</span>
        )}
        {pageMode !== "studio" ? (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setPageMode("studio")}
          >
            <Icon name="arrowLeft" /> {t("settings.backToStudio")}
          </button>
        ) : (
          status && (
            // Genişletme motoru açık bir anahtarla açılıp kapanır (R4.4, Saul kararı)
            <label
              className={`engine-switch ${status.paused ? "is-paused" : "is-active"}`}
              title={status.paused ? t("status.resume") : t("status.pause")}
            >
              <Toggle
                checked={!status.paused}
                onChange={() => void onTogglePause()}
                aria-label={t("status.engineSwitch")}
              />
              <EngineIndicator paused={status.paused} />
              <span>{status.paused ? t("status.paused") : t("status.active")}</span>
            </label>
          )
        )}
      </div>

      <div className="topbar-right" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="command-search-pill"
          title={t("tip.paletteBtn")}
          onClick={() => setShowPalette(true)}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span className="muted">{t("studio.searchOrCommand")}</span>
          <span className="command-search-kbd">
            <KbdGroup shortcut="Ctrl+K" />
          </span>
        </button>

        <div className="dropdown-wrap">
          <button
            type="button"
            className="icon-btn"
            title={t("studio.moreActions")}
            onClick={() => setShowMoreMenu((v) => !v)}
          >
            ⋯
          </button>
          {showMoreMenu && (
            <div className="dropdown-menu">
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  void onNewFromClipboard();
                }}
              >
                {t("toolbar.fromClipboard")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  setShowBulkModal(true);
                }}
              >
                {t("studio.bulkAddBtn")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMenu(false);
                  onOpenImport();
                }}
              >
                {t("import.menuEntry")}
              </button>
              <div className="menu-divider" />
              <button type="button" onClick={onOpenLibraryExport}>
                {t("export.menuEntry")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
