import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { KEY_STEP_PX } from "./panelLayout";

interface PanelSplitterProps {
  label: string;
  /** Soldaki sütunun şimdiki genişliği (px) */
  value: number;
  /** Ayırıcının çalışma alanının solundan uzaklığı (px) */
  left: number;
  min: number;
  max: number;
  /** Yeni genişlik istenir; üst bileşen pencereye göre kısıp kaydeder */
  onChange: (px: number) => void;
  /** Çift tık: sütun varsayılan genişliğine döner */
  onReset: () => void;
}

/** İki sütun arasındaki sürüklenebilir sınır (R4.10): fare, dokunma ve ok tuşları. */
export function PanelSplitter({ label, value, left, min, max, onChange, onReset }: PanelSplitterProps) {
  const drag = useRef<{ startX: number; startValue: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startX: e.clientX, startValue: value };
    setDragging(true);
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    onChange(drag.current.startValue + (e.clientX - drag.current.startX));
  }
  function endDrag(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowLeft") onChange(value - KEY_STEP_PX);
    else if (e.key === "ArrowRight") onChange(value + KEY_STEP_PX);
    else return;
    e.preventDefault();
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      className={`panel-splitter ${dragging ? "is-dragging" : ""}`}
      style={{ left }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
