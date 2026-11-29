import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type SetStateAction,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";
import { actionIds, clickRow, type ListSelection } from "./listSelection";
import {
  idsHitByRect,
  marqueeSelectionIds,
  normalizeRect,
  type MarqueeItem,
  type Rect,
} from "./marquee";
import { previewText } from "./varTokens";
import { VarPreview } from "./VarPreview";
import { ClipboardList, StatsList, TrashList } from "./StudioSideViews";
import {
  CASE_MODE_SYMBOLS,
  formatRelativeDate,
  type ContextMenuState,
  type SidebarView,
  type SortMode,
} from "./studioHelpers";
import type { ClipboardHistoryRecord, FolderTrashItem, PhraseRecord, UsageStats } from "./types";
import { Icon } from "../design/Icon";
import { HoldButton } from "../design/HoldButton";
import { STAGGER_ACTIVE_MS, staggerDelayMs, viewKeyOf } from "./microMotion";

type SetMessage = Dispatch<SetStateAction<string | null>>;

interface StudioPhraseListProps {
  view: SidebarView;
  centerTitle: string;
  trashCount: number;
  clipboardCount: number;
  displayedPhrases: PhraseRecord[];
  displayedOrder: number[];
  filteredClipboard: ClipboardHistoryRecord[];
  stats: UsageStats | null;
  selection: ListSelection;
  setSelection: Dispatch<SetStateAction<ListSelection>>;
  /** Az önce klasöre bırakılan satırlar kısa süre vurgulanır (R4.9) */
  flashIds: number[];
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
  sortMode: SortMode;
  setSortMode: Dispatch<SetStateAction<SortMode>>;
  swipedId: number | null;
  setSwipedId: Dispatch<SetStateAction<number | null>>;
  openDraftId: number | null;
  startEdit: (p: PhraseRecord) => void;
  openNewDraft: (prefillContent?: string, prefillHtml?: string | null) => void;
  /** Sağdaki ifade formunu aç/kapat düğmesi (geniş görünümlerde form yok) (R4.10) */
  showEditorToggle: boolean;
  editorCollapsed: boolean;
  onToggleEditor: () => void;
  onConvertClipboard: (content: string, html: string | null) => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState>>;
  handleSoftDelete: (id: number) => Promise<void>;
  folderTrash: FolderTrashItem[];
  loadAll: () => Promise<void>;
  setError: SetMessage;
  setNotice: SetMessage;
}

/** Orta sütun: başlık, toplu seçim çubuğu, arama/sıralama ve ifade listesi. */
export function StudioPhraseList({
  view,
  centerTitle,
  trashCount,
  clipboardCount,
  displayedPhrases,
  displayedOrder,
  filteredClipboard,
  stats,
  selection,
  setSelection,
  flashIds,
  query,
  setQuery,
  sortMode,
  setSortMode,
  swipedId,
  setSwipedId,
  openDraftId,
  startEdit,
  openNewDraft,
  showEditorToggle,
  editorCollapsed,
  onToggleEditor,
  onConvertClipboard,
  setContextMenu,
  handleSoftDelete,
  folderTrash,
  loadAll,
  setError,
  setNotice,
}: StudioPhraseListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  /** Boş alandan başlayan seçim dikdörtgeni: kaydırma alanı içerik koordinatları (R4.9) */
  const [marqueeStart, setMarqueeStart] = useState<{
    x: number;
    y: number;
    additive: boolean;
    base: number[];
  } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null);
  // Effect her seçim değişiminde yeniden kurulmasın diye en güncel değerler ref'te
  const orderRef = useRef(displayedOrder);
  orderRef.current = displayedOrder;

  // Görünüm/klasör değişince satırlar sırayla gelir (R3.0g); arama ve yeniden çizimde değil
  const viewKey = viewKeyOf(view);
  const lastViewKeyRef = useRef(viewKey);
  const [staggering, setStaggering] = useState(false);
  useLayoutEffect(() => {
    if (lastViewKeyRef.current === viewKey) return;
    lastViewKeyRef.current = viewKey;
    setStaggering(true);
    const timer = window.setTimeout(() => setStaggering(false), STAGGER_ACTIVE_MS);
    return () => window.clearTimeout(timer);
  }, [viewKey]);

  useEffect(() => {
    const start = marqueeStart;
    const box = scrollRef.current;
    if (!start || !box) return;
    const MOVE_THRESHOLD_PX = 4;
    let moved = false;

    function toContent(clientX: number, clientY: number) {
      const el = scrollRef.current!;
      const b = el.getBoundingClientRect();
      return {
        x: Math.min(Math.max(clientX - b.left + el.scrollLeft, 0), el.scrollWidth),
        y: Math.min(Math.max(clientY - b.top + el.scrollTop, 0), el.scrollHeight),
      };
    }

    function onMove(e: MouseEvent) {
      const p = toContent(e.clientX, e.clientY);
      if (!moved && Math.hypot(p.x - start!.x, p.y - start!.y) < MOVE_THRESHOLD_PX) return;
      moved = true;
      const rect = normalizeRect(start!.x, start!.y, p.x, p.y);
      setMarqueeRect(rect);
      const el = scrollRef.current!;
      const b = el.getBoundingClientRect();
      const items: MarqueeItem[] = [];
      el.querySelectorAll<HTMLElement>("[data-phrase-id]").forEach((row) => {
        const r = row.getBoundingClientRect();
        items.push({
          id: Number(row.dataset.phraseId),
          rect: {
            left: r.left - b.left + el.scrollLeft,
            top: r.top - b.top + el.scrollTop,
            right: r.right - b.left + el.scrollLeft,
            bottom: r.bottom - b.top + el.scrollTop,
          },
        });
      });
      const hits = marqueeSelectionIds(
        orderRef.current,
        start!.base,
        idsHitByRect(items, rect),
        start!.additive,
      );
      setSelection((prev) => ({ ids: hits, anchor: hits[0] ?? prev.anchor }));
    }

    function onUp() {
      setMarqueeStart(null);
      setMarqueeRect(null);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [marqueeStart, setSelection]);

  /** Satır, düğme ya da girdi dışındaki boş alanda sol tuş seçim dikdörtgenini başlatır. */
  function handleScrollMouseDown(e: ReactMouseEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if (view.kind === "clipboard" || view.kind === "stats" || view.kind === "trash") return;
    if (
      (e.target as HTMLElement).closest(
        "[data-phrase-id], button, input, select, textarea, a, .empty-state",
      )
    ) {
      return;
    }
    const el = e.currentTarget;
    const b = el.getBoundingClientRect();
    // Kaydırma çubuğuna basış seçim başlatmaz
    if (e.clientX - b.left >= el.clientWidth) return;
    // Metin seçimi başlamasın
    e.preventDefault();
    const additive = e.ctrlKey || e.metaKey;
    setMarqueeStart({
      x: e.clientX - b.left + el.scrollLeft,
      y: e.clientY - b.top + el.scrollTop,
      additive,
      base: additive ? selection.ids : [],
    });
  }

  async function handleEmptyTrash() {
    setError(null);
    try {
      await invoke<number>("empty_trash");
      await loadAll();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  async function handleClearClipboard() {
    setError(null);
    try {
      await invoke<number>("clear_clipboard_history");
      await loadAll();
    } catch (err) {
      setError(t("error.generic", { message: String(err) }));
    }
  }

  /** Tık / Ctrl+tık / Shift+tık (R3.1, `listSelection.ts`) */
  function handleRowClick(p: PhraseRecord, e: ReactMouseEvent) {
    const r = clickRow(
      selection,
      displayedOrder,
      p.id,
      { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey },
      openDraftId,
    );
    setSelection(r.sel);
    if (r.open) {
      setSwipedId(null);
      startEdit(p);
    }
  }

  return (
    <section className="fluent-list-col">
      <div className="list-col-head">
        <h2>{centerTitle}</h2>
        {view.kind === "trash" ? (
          trashCount > 0 && (
            // Onay penceresi yerine basılı tutma (R3.0g)
            <HoldButton
              className="btn btn-danger btn-sm"
              label={t("studio.emptyTrashHold")}
              onConfirm={() => void handleEmptyTrash()}
            >
              {t("studio.emptyTrash")}
            </HoldButton>
          )
        ) : view.kind === "clipboard" ? (
          clipboardCount > 0 && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => void handleClearClipboard()}
            >
              {t("studio.clearClipboard")}
            </button>
          )
        ) : (
          <div className="row-actions" onClick={(e) => e.stopPropagation()}>
            {/* Listeyi dışa aktarma menüde ve komut paletinde (R4.7) */}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              title={t("tip.newPhrase")}
              onClick={() => openNewDraft()}
            >
              <Icon name="plus" /> {t("toolbar.newPhrase")}
            </button>
            {showEditorToggle && (
              <button
                type="button"
                className="icon-btn editor-toggle-btn"
                aria-pressed={!editorCollapsed}
                aria-label={editorCollapsed ? t("studio.expandEditor") : t("studio.collapseEditor")}
                title={editorCollapsed ? t("studio.expandEditor") : t("studio.collapseEditor")}
                onClick={onToggleEditor}
              >
                <Icon name="panelRight" />
              </button>
            )}
          </div>
        )}
      </div>

      {selection.ids.length > 1 &&
        view.kind !== "clipboard" &&
        view.kind !== "stats" &&
        view.kind !== "trash" && (
          <div
            className="bulk-selection-bar"
            role="status"
            title={t("studio.bulkHint")}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="bulk-count">
              {t("studio.bulkSelected", { count: selection.ids.length })}
            </span>
            <button
              type="button"
              className="mini-icon-btn"
              title={t("studio.bulkClear")}
              aria-label={t("studio.bulkClear")}
              onClick={() => setSelection((prev) => ({ ...prev, ids: [] }))}
            >
              ×
            </button>
          </div>
        )}

      {view.kind !== "stats" && (
        <div className="list-filter-bar">
          <input
            className="filter-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("toolbar.searchPlaceholder")}
          />
          {(view.kind === "all" ||
            view.kind === "folder" ||
            view.kind === "recent") && (
            <select
              className="sort-pill-select"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label={t("studio.sortLabel")}
            >
              <option value="updated">{t("studio.sortUpdated")}</option>
              <option value="uses">{t("studio.sortUses")}</option>
              <option value="abbr">{t("studio.sortAbbr")}</option>
              <option value="recent">{t("studio.sortRecent")}</option>
            </select>
          )}
        </div>
      )}

      <div
        ref={scrollRef}
        className={`list-scroll ${marqueeStart ? "is-marquee" : ""}`}
        onMouseDown={handleScrollMouseDown}
      >
        {marqueeRect && (
          <div
            className="marquee-rect"
            style={{
              left: marqueeRect.left,
              top: marqueeRect.top,
              width: marqueeRect.right - marqueeRect.left,
              height: marqueeRect.bottom - marqueeRect.top,
            }}
          />
        )}
        {view.kind === "clipboard" ? (
          <ClipboardList
            items={filteredClipboard}
            onConvert={onConvertClipboard}
            setError={setError}
            setNotice={setNotice}
          />
        ) : view.kind === "stats" ? (
          <StatsList stats={stats} />
        ) : view.kind === "trash" ? (
          <TrashList
            phrases={displayedPhrases}
            folders={folderTrash}
            query={query}
            loadAll={loadAll}
            setError={setError}
            setNotice={setNotice}
          />
        ) : displayedPhrases.length === 0 && query.trim() ? (
          // Arama sonuç vermedi: "henüz ifade yok" demek yanıltıcı olur (R4.3)
          <div className="empty-state">
            <p className="muted">{t("list.noResults", { query: query.trim() })}</p>
            <button type="button" className="btn btn-sm" onClick={() => setQuery("")}>
              {t("list.clearSearch")}
            </button>
          </div>
        ) : displayedPhrases.length === 0 ? (
          <div className="empty-state">
            <p className="muted">{t("list.emptyTitle")}</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openNewDraft()}
            >
              <Icon name="plus" /> {t("toolbar.newPhrase")}
            </button>
          </div>
        ) : (
          displayedPhrases.map((p, index) => {
            const isOpen = openDraftId === p.id;
            // Çoklu seçimde yalnız seçilenler vurgulanır; açık satır sol çizgisini korur
            const isSelected =
              selection.ids.length > 0 ? selection.ids.includes(p.id) : isOpen;
            const isSwiped = swipedId === p.id;
            const preview = previewText(p.content);
            const title = p.description.trim() || preview;
            // Açıklama içeriğin başıyla aynıysa (ya da başlık içerikten geldiyse) içerik
            // satırı aynı yazıyı tekrar etmez (R4.7).
            const showPreview = !preview.trim().startsWith(title.trim());
            const caseMode = CASE_MODE_SYMBOLS[p.case_mode];
            const caseLabel = `${t("form.caseModeLabel")}: ${t(caseMode.labelKey)}`;
            const staggerDelay = staggering ? staggerDelayMs(index) : null;
            return (
              <div
                key={p.id}
                data-phrase-id={p.id}
                className={`swipe-row-wrap ${isSwiped ? "is-swiped" : ""} ${staggerDelay !== null ? "is-stagger-in" : ""}`}
                style={staggerDelay !== null ? { animationDelay: `${staggerDelay}ms` } : undefined}
                onWheel={(e) => {
                  if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 16) {
                    setSwipedId(e.deltaX > 0 ? p.id : null);
                  }
                }}
              >
                <button
                  type="button"
                  className="swipe-delete-btn"
                  tabIndex={isSwiped ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleSoftDelete(p.id);
                    setSwipedId(null);
                  }}
                >
                  {t("studio.swipeDelete")}
                </button>
                <div
                  draggable
                  onDragStart={(e) => {
                    const dragIds = actionIds(selection, displayedOrder, p.id);
                    e.dataTransfer.setData("text/plain", String(p.id));
                    e.dataTransfer.setData(
                      "application/x-meetin-phrase-ids",
                      JSON.stringify(dragIds),
                    );
                    e.dataTransfer.effectAllowed = "copyMove";
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({
                      kind: "phrase",
                      x: Math.min(e.clientX, window.innerWidth - 230),
                      y: Math.min(e.clientY, window.innerHeight - 280),
                      phrase: p,
                      ids: actionIds(selection, displayedOrder, p.id),
                    });
                  }}
                  onMouseDown={(e) => {
                    // Shift+tık metin seçmesin
                    if (e.shiftKey) e.preventDefault();
                  }}
                  onClick={(e) => handleRowClick(p, e)}
                  title={t("studio.rowHint")}
                  className={`phrase-list-row is-clickable swipe-row-front ${isSelected ? "is-selected" : ""} ${isOpen ? "is-open" : ""} ${flashIds.includes(p.id) ? "is-flash" : ""}`}
                  aria-current={isOpen ? "true" : undefined}
                >
                  <div className="row-top-line">
                    <span className="abbr-chip">{p.abbr}</span>
                    <span
                      className="row-case-badge"
                      title={caseLabel}
                      aria-label={caseLabel}
                    >
                      {caseMode.symbol}
                    </span>
                    <strong className="row-title">{title}</strong>
                    <span className="row-date">
                      {formatRelativeDate(p.last_used_at ?? p.updated_at)}
                    </span>
                  </div>
                  {showPreview && (
                    <div className="row-preview-line">
                      <VarPreview text={p.content} />
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
