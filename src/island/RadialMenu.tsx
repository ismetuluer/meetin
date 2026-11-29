import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type KeyboardEvent,
  type MouseEvent,
  type SetStateAction,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { Icon, type IconName } from "../design/Icon";
import { t } from "../i18n";
import { MeetinSheep } from "../mascot/MeetinSheep";
import type { SheepView } from "./islandTypes";
import {
  RADIAL_ITEM_RADIUS,
  layoutRadialItems,
  radialLabelCenter,
  radialStep,
} from "./radialLayout";

/** `open_mascot_radial` yanıtı: pencere kenarı ve koyunun pencere içindeki merkezi (mantıksal px). */
export interface RadialWindowLayout {
  size: number;
  sheep_x: number;
  sheep_y: number;
}

export interface RadialItem {
  id: string;
  icon: IconName;
  label: string;
  danger?: boolean;
  /** Eylemi yapar ve menüyü kapatır; hata fırlatırsa çağıran gösterir. */
  run: () => Promise<void>;
}

export interface RadialItemsDeps {
  paused: boolean;
  soundEnabled: boolean;
  setSoundEnabled: Dispatch<SetStateAction<boolean>>;
  mascotSize: "small" | "normal" | "large";
  soundBaa: boolean;
  soundThrow: boolean;
  soundImpact: boolean;
  basketballMode: boolean;
  closeToMascot: () => Promise<void>;
  /** Boş ekleme adasını açar (R4.14: menüden hızlı ifade ekleme). */
  openAddIsland: (initialText: string) => Promise<void>;
}

/** Sağ tık menüsünün eylemleri (R3.0g: dairesel menü, eski dikey liste yerine). */
export function buildRadialItems({
  paused,
  soundEnabled,
  setSoundEnabled,
  mascotSize,
  soundBaa,
  soundThrow,
  soundImpact,
  basketballMode,
  closeToMascot,
  openAddIsland,
}: RadialItemsDeps): RadialItem[] {
  return [
    {
      id: "pause",
      icon: paused ? "play" : "pause",
      label: paused ? t("status.resume") : t("status.pause"),
      run: async () => {
        await invoke("toggle_pause");
        await closeToMascot();
      },
    },
    {
      id: "add",
      icon: "plus",
      label: t("mascot.menuQuickAdd"),
      run: async () => {
        await openAddIsland("");
      },
    },
    {
      id: "studio",
      icon: "panelRight",
      label: t("mascot.menuStudio"),
      run: async () => {
        await invoke("open_studio_window");
        await closeToMascot();
      },
    },
    {
      id: "sound",
      icon: soundEnabled ? "volumeOff" : "volumeOn",
      label: soundEnabled ? t("mascot.menuMute") : t("mascot.menuUnmute"),
      run: async () => {
        const nextSound = !soundEnabled;
        setSoundEnabled(nextSound);
        try {
          await invoke("set_mascot_prefs", {
            sound: nextSound,
            size: mascotSize,
            soundBaa,
            soundThrow,
            soundImpact,
          });
        } catch (err) {
          setSoundEnabled(!nextSound);
          throw err;
        }
        await closeToMascot();
      },
    },
    {
      id: "basket",
      icon: "ball",
      label: basketballMode ? t("mascot.menuBasketStop") : t("mascot.menuBasketStart"),
      run: async () => {
        await invoke("toggle_basketball_game");
        await closeToMascot();
      },
    },
    {
      id: "hide",
      icon: "eyeOff",
      label: t("mascot.menuHide"),
      run: async () => {
        await closeToMascot();
        await invoke("toggle_mascot_visible");
      },
    },
    {
      id: "quit",
      icon: "power",
      label: t("mascot.menuQuit"),
      danger: true,
      run: async () => {
        await invoke("quit_app");
      },
    },
  ];
}

interface RadialMenuProps {
  /** Pencere büyüyene kadar null: koyun yanlış yerde görünüp sıçramasın diye boş çizilir. */
  layout: RadialWindowLayout | null;
  items: RadialItem[];
  sheep: SheepView;
  sheepPx: number;
  showUpdateDot: boolean;
  onClose: () => void;
  onError: (err: unknown) => void;
}

/** Koyunun çevresinde yaylı açılan dairesel menü (R3.0g Radial Menu). */
export function RadialMenu({
  layout,
  items,
  sheep,
  sheepPx,
  showUpdateDot,
  onClose,
  onError,
}: RadialMenuProps) {
  const [current, setCurrent] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const arrangement = useMemo(
    () =>
      layout
        ? layoutRadialItems({
            count: items.length,
            size: layout.size,
            sheepX: layout.sheep_x,
            sheepY: layout.sheep_y,
          })
        : null,
    [layout, items.length],
  );

  const ready = arrangement !== null;
  useEffect(() => {
    if (ready) itemRefs.current[0]?.focus();
  }, [ready]);

  if (!layout || !arrangement) {
    return <div className="radial-root" />;
  }

  function focusItem(index: number) {
    setCurrent(index);
    itemRefs.current[index]?.focus();
  }

  function handleKeyDown(e: KeyboardEvent) {
    const count = items.length;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      focusItem(radialStep(current, count, 1));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      focusItem(radialStep(current, count, -1));
    } else if (e.key === "Home") {
      e.preventDefault();
      focusItem(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusItem(count - 1);
    }
  }

  // Saydam alana tık (sol ya da sağ) menüyü kapatır
  function handleBackdrop(e: MouseEvent) {
    e.preventDefault();
    if (e.target === e.currentTarget) onClose();
  }

  const labelItem = hovered === null ? null : items[hovered];
  const labelPos =
    labelItem && hovered !== null
      ? radialLabelCenter(
          arrangement.points[hovered],
          layout.sheep_x,
          layout.sheep_y,
          layout.size,
          labelItem.label.length * 3.6 + 12,
        )
      : null;

  return (
    <div
      className="radial-root"
      role="menu"
      aria-label={t("mascot.radialAria")}
      onKeyDown={handleKeyDown}
      onClick={handleBackdrop}
      onContextMenu={handleBackdrop}
    >
      <button
        type="button"
        className="radial-sheep"
        aria-label={t("mascot.radialClose")}
        title={t("mascot.radialClose")}
        style={{ left: layout.sheep_x, top: layout.sheep_y }}
        onClick={onClose}
        onContextMenu={handleBackdrop}
      >
        <MeetinSheep
          ref={sheep.svgRef}
          anim={sheep.anim}
          size={sheepPx}
          pupilOffset={sheep.pupilOffset}
          pausedMotion={!sheep.isVisible}
          showUpdateDot={showUpdateDot}
        />
      </button>

      {items.map((item, i) => {
        const p = arrangement.points[i];
        return (
          <button
            key={item.id}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            type="button"
            role="menuitem"
            className={`radial-item${item.danger ? " is-danger" : ""}`}
            aria-label={item.label}
            title={item.label}
            tabIndex={i === current ? 0 : -1}
            style={
              {
                left: layout.sheep_x,
                top: layout.sheep_y,
                width: RADIAL_ITEM_RADIUS * 2,
                height: RADIAL_ITEM_RADIUS * 2,
                "--dx": `${p.dx}px`,
                "--dy": `${p.dy}px`,
                "--i": i,
              } as CSSProperties
            }
            onFocus={() => {
              setCurrent(i);
              setHovered(i);
            }}
            onBlur={() => setHovered((h) => (h === i ? null : h))}
            onPointerEnter={() => setHovered(i)}
            onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
            onClick={() => {
              item.run().catch(onError);
            }}
          >
            <Icon name={item.icon} size={18} />
          </button>
        );
      })}

      {labelItem && labelPos && (
        <div
          className="radial-label"
          aria-hidden="true"
          style={{ left: labelPos.x, top: labelPos.y }}
        >
          {labelItem.label}
        </div>
      )}
    </div>
  );
}
