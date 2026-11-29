import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { depthLayer, STACK_PEEK, STACK_PEEK_OFFSET_PX, STACK_STEP_PX } from "../studio/microMotion";
import { springDurationMs, YAY } from "./motion";
import "./stackPanel.css";

export interface StackItem {
  id: number;
  /** Üst satır: ör. "bugün · 14:32" */
  meta: string;
  /** Tek satıra kırpılan önizleme */
  preview: ReactNode;
}

interface StackPanelProps {
  open: boolean;
  items: StackItem[];
  title: string;
  closeLabel: string;
  emptyText: string;
  actionLabel: string;
  onAction: (id: number) => void;
  onClose: () => void;
}

/** Kart yüksekliği (stackPanel.css ile aynı); adım ve yığın ölçüleri microMotion.ts'te */
const CARD_PX = 56;

/**
 * Yığın panel (R3.0d). Açılınca kartlar üst üste yığılı başlar ve yayla listeye dağılır;
 * kapanırken yeniden yığılır, sonra kaybolur. Derinlik yığını (R3.0g): üst kart tam boyutta, arkadakiler
 * küçük ve kaymış; açılırken kartlar sırayla gecikmeyle arkadan gelir, üzerine gelinen/odaklanan kart kalkar.
 * Yığılıyken kartlar etkileşime kapalıdır.
 */
export function StackPanel({
  open,
  items,
  title,
  closeLabel,
  emptyText,
  actionLabel,
  onAction,
  onClose,
}: StackPanelProps) {
  const [visible, setVisible] = useState(open);
  const [fanned, setFanned] = useState(false);

  useEffect(() => {
    if (open) {
      setVisible(true);
      // İki kare bekle: önce yığılı hâl çizilsin, sonra dağılma geçişi başlasın.
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setFanned(true));
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }
    setFanned(false);
    const id = window.setTimeout(() => setVisible(false), springDurationMs(YAY));
    return () => window.clearTimeout(id);
  }, [open]);

  if (!visible) return null;

  const height = fanned
    ? items.length * STACK_STEP_PX - (STACK_STEP_PX - CARD_PX)
    : CARD_PX + Math.min(items.length - 1, STACK_PEEK) * STACK_PEEK_OFFSET_PX;

  const cardStyle = (i: number): CSSProperties => {
    const layer = depthLayer(i, items.length, fanned);
    return {
      transform: `translateY(${layer.y}px) scale(${layer.scale})`,
      opacity: layer.opacity,
      zIndex: layer.z,
      transitionDelay: layer.delayMs > 0 ? `${layer.delayMs}ms` : undefined,
    };
  };

  return (
    <section className={`meetin-stack ${fanned ? "is-fanned" : ""}`} aria-label={title}>
      <div className="meetin-stack-head">
        <span>{title}</span>
        <button type="button" className="meetin-stack-close" aria-label={closeLabel} title={closeLabel} onClick={onClose}>
          <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
            <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {items.length === 0 ? (
        <p className="meetin-stack-empty">{emptyText}</p>
      ) : (
        <div className="meetin-stack-scroll">
          <ol className="meetin-stack-cards" style={{ height }}>
            {items.map((item, i) => (
              <li key={item.id} className="meetin-stack-card" style={cardStyle(i)} inert={!fanned}>
                <div className="meetin-stack-text">
                  <span className="meetin-stack-meta">{item.meta}</span>
                  <span className="meetin-stack-preview">{item.preview}</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => onAction(item.id)}>
                  {actionLabel}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
