import { RING_CIRCUMFERENCE, RING_RADIUS, ringDashOffset } from "../studio/microMotion";
import "./moments.css";

interface DownloadRingProps {
  /** 0..100; verilmezse (bayt ilerlemesi yoksa) dönen çeyrek halka gösterilir */
  percent?: number | null;
  /** Ekran okuyucu adı */
  label: string;
}

/**
 * İndirme halkası (R3.0g Download Ring). İlerleme biliniyorsa halka yüzdeyle dolar ve yüzde
 * yazılır; bilinmiyorsa belirsiz (dönen çeyrek halka). Hareket azaltmada dönüş yoktur.
 */
export function DownloadRing({ percent = null, label }: DownloadRingProps) {
  const rounded = percent === null ? null : Math.round(Math.min(100, Math.max(0, percent)));
  return (
    <span
      className="download-ring"
      role="progressbar"
      aria-label={label}
      title={label}
      aria-valuemin={rounded === null ? undefined : 0}
      aria-valuemax={rounded === null ? undefined : 100}
      aria-valuenow={rounded ?? undefined}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <circle className="ring-track" cx="12" cy="12" r={RING_RADIUS} />
        <circle
          className={rounded === null ? "ring-arc is-indeterminate" : "ring-arc"}
          cx="12"
          cy="12"
          r={RING_RADIUS}
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={ringDashOffset(rounded ?? 25)}
        />
      </svg>
      {rounded !== null && <span className="ring-percent">{rounded}%</span>}
    </span>
  );
}
