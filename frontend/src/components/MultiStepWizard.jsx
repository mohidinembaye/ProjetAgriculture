import React from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';

/**
 * Composant réutilisable MultiStepWizard (2026) :
 * - Indicateur d'étapes animé avec coche de complétion
 * - Barre de progression fluide dégradée
 * - Transitions glissées entre étapes
 * - Validation par étape avec retour chaleureux
 */
export function MultiStepWizard({
  steps,
  currentStep,
  onStepChange,
  onNext,
  onPrev,
  onSubmit,
  submitting = false,
  submitLabel = 'Valider',
  nextLabel = 'Continuer',
  prevLabel = 'Précédent',
  disableNext = false,
  disableSubmit = false,
  footerExtra = null,
  children
}) {
  const total = steps.length;
  const isFirst = currentStep === 0;
  const isLast = currentStep === total - 1;
  const progressPct = Math.round(((currentStep + 1) / Math.max(1, total)) * 100);

  function handlePrimary(e) {
    e.preventDefault();
    if (isLast) {
      onSubmit?.(e);
    } else {
      onNext?.();
    }
  }

  return (
    <form className="wizard-shell" onSubmit={handlePrimary} noValidate>
      {/* Barre de progression fluide + compteur */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
          <span className="mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>
            Étape {currentStep + 1} sur {total}
          </span>
          <span style={{ fontWeight: 700, color: 'var(--on-surface-variant)' }}>
            {steps[currentStep]?.title}
          </span>
        </div>
        <div className="wizard-progress-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="wizard-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {/* Pilules d'étapes avec coche de complétion */}
      <div className="wizard-steps-nav" role="list" aria-label="Étapes du formulaire">
        {steps.map((step, idx) => {
          const isCompleted = idx < currentStep;
          const isActive = idx === currentStep;
          const canJump = isCompleted && typeof onStepChange === 'function';
          return (
            <button
              key={step.id || step.title || idx}
              type="button"
              role="listitem"
              aria-current={isActive ? 'step' : undefined}
              disabled={!canJump}
              onClick={() => canJump && onStepChange(idx)}
              className={`wizard-step-pill ${isActive ? 'active' : isCompleted ? 'completed' : ''} ${
                canJump ? 'clickable' : ''
              }`}
            >
              <span className="wizard-step-circle" aria-hidden="true">
                {isCompleted ? <Check size={15} strokeWidth={3} /> : idx + 1}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: '0.82rem', fontWeight: 800, lineHeight: 1.2 }}>
                  {step.title}
                </span>
                {step.subtitle && (
                  <span
                    style={{
                      display: 'block',
                      fontSize: '0.72rem',
                      opacity: isActive ? 0.85 : 0.72,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {step.subtitle}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Contenu glissé de l'étape active */}
      <div key={`step-pane-${currentStep}`} className="wizard-step-enter">
        {children}
      </div>

      {/* Barre d'actions Précédent / Continuer / Valider */}
      <div className="wizard-footer">
        <div>
          {!isFirst ? (
            <button type="button" className="btn btn-secondary" onClick={onPrev} disabled={submitting}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>{prevLabel}</span>
            </button>
          ) : (
            footerExtra || <span />
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitting || (isLast ? disableSubmit : disableNext)}
        >
          <span>{submitting ? 'Traitement en cours...' : isLast ? submitLabel : nextLabel}</span>
          {!isLast && <ArrowRight size={16} aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}
