import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";
import { Icon } from "../design/Icon";
import { MeetinSheep } from "../mascot/MeetinSheep";
import {
  ONBOARDING_STEPS,
  checklistDoneCount,
  deriveChecklist,
  dotState,
  isFirstStep,
  isLastStep,
  nextStep,
  prevStep,
  stepLabelValues,
  trackFill,
  type ChecklistId,
  type OnboardingStep,
} from "./onboardingLogic";

interface OnboardingModalProps {
  initialName: string;
  /** Çöpte olmayan ifade sayısı (Checklist: "İlk ifadeyi oluştur") */
  phraseCount: number;
  /** Toplam genişletme sayısı; istatistik henüz yüklenmediyse null */
  usageTotal: number | null;
  /** Klasör sayısı */
  folderCount: number;
  onFinish: () => void;
}

const TASK_LABELS: Record<ChecklistId, "onboarding.task.phrase" | "onboarding.task.expand" | "onboarding.task.folder"> = {
  phrase: "onboarding.task.phrase",
  expand: "onboarding.task.expand",
  folder: "onboarding.task.folder",
};

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export function OnboardingModal({
  initialName,
  phraseCount,
  usageTotal,
  folderCount,
  onFinish,
}: OnboardingModalProps) {
  const [step, setStep] = useState<OnboardingStep>(1);
  const [awake, setAwake] = useState(false);
  const [userName, setUserName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);

  const checklist = useMemo(
    () => deriveChecklist({ phraseCount, usageTotal, folderCount }),
    [phraseCount, usageTotal, folderCount],
  );
  const stepText = t("onboarding.stepOf", stepLabelValues(step));

  // Açılışta odak turun içine girer; kapanınca önceki öğeye döner.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    primaryRef.current?.focus();
    return () => previous?.focus();
  }, []);

  const handleWake = () => {
    setAwake(true);
  };

  const handleComplete = async () => {
    setBusy(true);
    setSaveError(null);
    try {
      await invoke("complete_onboarding", { userName: userName.trim() });
      onFinish();
    } catch (e) {
      setSaveError(t("onboarding.saveFailed", { message: String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      if (!busy) void handleComplete();
      return;
    }
    if (e.key !== "Tab" || !cardRef.current) return;
    const items = Array.from(cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const goNext = () => {
    handleWake();
    setStep((s) => nextStep(s));
  };

  const last = isLastStep(step);

  return (
    <div className="modal-backdrop" onKeyDown={handleKeyDown}>
      <div
        ref={cardRef}
        className="modal-card onboarding-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        <div className="modal-header">
          <h2 id="onboarding-title">{t("onboarding.title")}</h2>
          <button
            type="button"
            className="link-btn"
            disabled={busy}
            onClick={() => void handleComplete()}
            title={t("onboarding.skip")}
          >
            {t("onboarding.skip")}
          </button>
        </div>

        <div className="modal-body">
          <div
            className="step-track"
            role="progressbar"
            aria-label={stepText}
            aria-valuemin={1}
            aria-valuemax={ONBOARDING_STEPS}
            aria-valuenow={step}
            aria-valuetext={stepText}
            style={{ "--fill": trackFill(step) } as CSSProperties}
          >
            <span className="step-track-line" aria-hidden="true">
              <span className="step-track-fill" />
            </span>
            {Array.from({ length: ONBOARDING_STEPS }, (_, i) => i + 1).map((n) => {
              const state = dotState(n, step);
              return (
                <span key={n} className={`step-dot is-${state}`} aria-hidden="true">
                  <Icon name="check" size={12} />
                </span>
              );
            })}
          </div>
          <div className="step-nav">
            <button
              type="button"
              className="btn btn-sm step-arrow"
              aria-disabled={isFirstStep(step)}
              onClick={() => setStep((s) => prevStep(s))}
              title={t("onboarding.back")}
              aria-label={t("onboarding.back")}
            >
              <Icon name="arrowLeft" />
            </button>
            <button
              type="button"
              className="btn btn-sm step-arrow"
              aria-disabled={last}
              onClick={goNext}
              title={t("onboarding.next")}
              aria-label={t("onboarding.next")}
            >
              <Icon name="arrowRight" />
            </button>
          </div>

          <div className="onboarding-step" key={step}>
            {step === 1 && (
              <div className="onboarding-hero">
                <div
                  className="onboarding-wake"
                  onClick={handleWake}
                  title={t("onboarding.wakeBtn")}
                >
                  <MeetinSheep anim={awake ? "hop" : "sleep"} size={92} />
                </div>
                <strong>
                  {awake
                    ? t("onboarding.awakeTitle")
                    : t("onboarding.sleepTitle")}
                </strong>
                <p className="muted small">{t("onboarding.step1Desc")}</p>
                {!awake && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleWake}
                    title={t("onboarding.wakeBtn")}
                  >
                    {t("onboarding.wakeBtn")}
                  </button>
                )}
                <label className="onboarding-name">
                  <span className="tiny-label">{t("onboarding.nameLabel")}</span>
                  <input
                    className="input"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder={t("onboarding.namePlaceholder")}
                    title={t("onboarding.nameLabel")}
                  />
                </label>
              </div>
            )}

            {step === 2 && (
              <div className="onboarding-features">
                <div className="onboarding-feature-box">
                  <strong>1. {t("onboarding.feat1Title")}</strong>
                  <span className="muted small">{t("onboarding.feat1Desc")}</span>
                </div>
                <div className="onboarding-feature-box">
                  <strong>2. {t("onboarding.feat2Title")}</strong>
                  <span className="muted small">{t("onboarding.feat2Desc")}</span>
                </div>
                <div className="onboarding-feature-box">
                  <strong>3. {t("onboarding.feat3Title")}</strong>
                  <span className="muted small">{t("onboarding.feat3Desc")}</span>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="onboarding-hero">
                <MeetinSheep anim="thumbsup" size={76} />
                <strong>
                  {userName.trim()
                    ? t("onboarding.readyNamed", { name: userName.trim() })
                    : t("onboarding.readyAnon")}
                </strong>
                <p className="muted small">{t("onboarding.readyHint")}</p>
                <div className="onboarding-checklist">
                  <span className="tiny-label">
                    {t("onboarding.checklistTitle")} · {checklistDoneCount(checklist)} / {checklist.length}
                  </span>
                  <ul role="list" className="checklist">
                    {checklist.map((item) => (
                      <li
                        key={item.id}
                        className={`checklist-item ${item.done ? "is-done" : ""}`}
                      >
                        <span className="checklist-box" aria-hidden="true">
                          <Icon name="check" size={12} />
                        </span>
                        <span className="checklist-label">{t(TASK_LABELS[item.id])}</span>
                        {item.done && (
                          <span className="onboarding-sr">{t("onboarding.taskDone")}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
          {saveError && (
            <p className="muted small" role="alert">
              {saveError}
            </p>
          )}
        </div>

        <div className="modal-footer">
          <button
            ref={primaryRef}
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={last ? () => void handleComplete() : goNext}
            title={last ? t("onboarding.start") : t("onboarding.next")}
          >
            {last ? t("onboarding.start") : t("onboarding.next")}
          </button>
        </div>
      </div>
    </div>
  );
}
