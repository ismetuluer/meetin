import { useState, type CSSProperties } from "react";
import { nearestNotch, notchFraction, notchValues } from "../studio/microMotion";
import "./notchSlider.css";

interface NotchSliderProps {
  min: number;
  max: number;
  /** Yerel `step`: ok tuşları ve sürükleme bu adımla ilerler */
  step?: number;
  /** Çentikler arası değer; bırakınca en yakın çentiğe yaylanılır */
  notchStep: number;
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  /** Sürüklerken görünen değer balonunun yazısı */
  format?: (value: number) => string;
}

/**
 * Çentikli sürgü (R3.0g Notch Slider). Erişilebilirlik için yerel `<input type="range">`
 * kalır; çentik çizgileri, yaylanan görsel tutamaç ve değer balonu üstüne çizilir. Fare/dokunma
 * bırakılınca değer en yakın çentiğe oturur; klavye ince adımla (step) ilerler ve yaylanmaz.
 */
export function NotchSlider({
  min,
  max,
  step = 1,
  notchStep,
  value,
  onChange,
  ariaLabel,
  format = String,
}: NotchSliderProps) {
  const [dragging, setDragging] = useState(false);
  const style = { "--pos": notchFraction(value, min, max) } as CSSProperties;

  function release() {
    setDragging(false);
    const snapped = nearestNotch(value, min, max, notchStep);
    if (snapped !== value) onChange(snapped);
  }

  return (
    <div className="notch-slider" style={style} data-dragging={dragging ? "on" : undefined}>
      <div className="notch-ticks" aria-hidden="true">
        {notchValues(min, max, notchStep).map((n) => (
          <i
            key={n}
            className={n <= value ? "is-passed" : undefined}
            style={{ "--tick": notchFraction(n, min, max) } as CSSProperties}
          />
        ))}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        title={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={() => setDragging(true)}
        onPointerUp={release}
        onPointerCancel={release}
      />
      <span className="notch-thumb" aria-hidden="true">
        <b className="notch-bubble">{format(value)}</b>
      </span>
    </div>
  );
}
