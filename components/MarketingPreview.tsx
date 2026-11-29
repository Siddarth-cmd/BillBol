'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, AudioLines, ChevronLeft, Pause, Play, RotateCcw } from 'lucide-react';
import SunsetBeam from './SunsetBeam';

const stages = [
  ['Voice capture', 'A mechanic holds the mic during a repair.'],
  [
    'Transcript',
    '“Activa ka engine oil change kiya, brake pads replace kiye, chain adjustment ka 150 labour add karo.”',
  ],
  ['Repair identification', 'Engine oil changed. Brake pads replaced. Chain adjustment labour recorded.'],
  ['Structured job card', 'Engine oil · price needed. Brake pads · price needed. Chain adjustment labour · ₹150.'],
  ['Owner review', 'Confirm both part prices with the mechanic before issuing a complete bill.'],
  ['Itemised invoice', 'Chain adjustment labour · ₹150. The final invoice awaits confirmed part prices.'],
] as const;

export default function MarketingPreview({ compact = false }: { compact?: boolean }) {
  const [step, set] = useState(0);
  const [playing, play] = useState(false);

  useEffect(() => {
    if (!playing || step === stages.length - 1) return;
    const timer = window.setTimeout(() => set(step + 1), 2600);
    return () => window.clearTimeout(timer);
  }, [step, playing]);

  const formattedStep = String(step + 1).padStart(2, '0');
  const formattedTotal = String(stages.length).padStart(2, '0');

  return (
    <div className={'marketing-preview' + (compact ? ' compact' : '')} aria-label="Voice-to-invoice walkthrough">
      <div className="mp-header">
        <span className="mp-title">
          <AudioLines size={16} aria-hidden="true" />
          <span>Voice-to-invoice example</span>
          <span className="mp-demo-pill">Illustrative</span>
        </span>
        <small className="mp-counter">
          {formattedStep} / {formattedTotal}
        </small>
      </div>

      <div className="mp-steps" aria-hidden="true">
        {stages.map(([label], idx) => (
          <span
            key={label}
            className={'mp-step-dot' + (idx === step ? ' active' : idx < step ? ' done' : '')}
          />
        ))}
      </div>

      <SunsetBeam geometry="pill" className="mp-beam">
        <span className="mp-stage-label">{stages[step][0]}</span>
      </SunsetBeam>

      <p aria-live={playing ? 'off' : 'polite'}>{stages[step][1]}</p>

      <div className="mp-controls">
        <button
          type="button"
          className="mp-play-btn"
          onClick={() => {
            if (playing && step < stages.length - 1) {
              play(false);
              return;
            }
            if (step === stages.length - 1) set(0);
            play(true);
          }}
        >
          {step === stages.length - 1 ? (
            <RotateCcw size={14} aria-hidden="true" />
          ) : playing ? (
            <Pause size={14} aria-hidden="true" />
          ) : (
            <Play size={14} aria-hidden="true" />
          )}
          <span>{step === stages.length - 1 ? 'Replay' : playing ? 'Pause' : 'Play example'}</span>
        </button>

        <span className="mp-nav-group">
          <button
            type="button"
            className="mp-nav-btn"
            aria-label="Previous example stage"
            disabled={!step}
            onClick={() => {
              play(false);
              set(step - 1);
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="mp-nav-btn"
            aria-label="Next example stage"
            disabled={step === stages.length - 1}
            onClick={() => {
              play(false);
              set(step + 1);
            }}
          >
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </span>
      </div>
    </div>
  );
}
