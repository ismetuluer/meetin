import "./moments.css";

/**
 * Üç zıplayan nokta (R3.0g Three Dot Bounce): içe aktarma ve güncelleme denetimi gibi kısa
 * beklemelerde. Ekran okuyucuya `label` okunur; yanında aynı yazı zaten görünüyorsa `label`
 * verilmez ve noktalar yalnız süs olur (çift okunmaz). Hareket azaltmada noktalar durağandır.
 */
export function LoadingDots({ label }: { label?: string }) {
  if (!label) {
    return (
      <span className="loading-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    );
  }
  return (
    <span className="loading-dots" role="status" aria-label={label}>
      <i />
      <i />
      <i />
    </span>
  );
}
