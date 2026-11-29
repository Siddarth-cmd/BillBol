'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, RotateCcw, Square, X } from 'lucide-react';
import SunsetBeam from './SunsetBeam';

export type VoicePhase =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'processing'
  | 'review'
  | 'error';

type VoiceProps = {
  lang: string;
  threshold: number;
  onTranscript: (text: string, confidence?: number) => void;
  onAttempt: (seconds: number, failed: boolean) => void;
  onTranscribeAudio?: (audio: Blob) => Promise<string>;
  disabled?: boolean;
  instruction?: string;
};

type SpeechResult = {
  isFinal: boolean;
  0: { transcript: string; confidence?: number };
};

type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

type RecognizerClass = new () => Recognizer;

function recognitionProvider() {
  const browser = window as Window & {
    SpeechRecognition?: RecognizerClass;
    webkitSpeechRecognition?: RecognizerClass;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

const noiseMessage = 'Awaaz saaf nahi aayi, phir se bolo.';
const errors: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in browser settings or type your update.',
  'service-not-allowed': 'Speech recognition is blocked by this browser. Type your update below.',
  'no-speech': 'No speech detected. Speak clearly and release after finishing.',
  network: 'The speech service could not connect. Retry or type your update below.',
  'audio-capture': 'No working microphone found. Check your input device or type your update.',
  'language-not-supported': 'This device does not recognise the selected language. Try another language in Settings.',
};

type Session = {
  release(): void;
  cancel(silent?: boolean): void;
  isTapMode(): boolean;
};

const maxSeconds = 20;

export default function Voice({
  lang,
  threshold,
  onTranscript,
  onAttempt,
  onTranscribeAudio,
  disabled,
  instruction,
}: VoiceProps) {
  const [mode, setMode] = useState<VoicePhase>('idle');
  const [beamStream, setBeamStream] = useState<MediaStream | null>(null);
  const [message, setMessage] = useState('');
  const [transcript, setTranscript] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [permission, setPermission] = useState('unknown');
  const [supported, setSupported] = useState<boolean | null>(null);
  const [tapActive, setTapActive] = useState(false);

  const session = useRef<Session | null>(null);
  const mic = useRef<HTMLButtonElement>(null);
  const handlers = useRef({ onAttempt, onTranscript, onTranscribeAudio });

  useEffect(() => {
    handlers.current = { onAttempt, onTranscript, onTranscribeAudio };
  }, [onAttempt, onTranscript, onTranscribeAudio]);

  useEffect(() => {
    let mounted = true;
    let access: PermissionStatus | undefined;
    queueMicrotask(() => {
      if (mounted) {
        setSupported(Boolean(recognitionProvider()) || Boolean(handlers.current.onTranscribeAudio));
      }
    });
    navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((status) => {
        if (!mounted) return;
        access = status;
        setPermission(status.state);
        status.onchange = () => setPermission(status.state);
      })
      .catch(() => {});
    const hidden = () => {
      if (document.hidden) session.current?.cancel();
    };
    const blur = () => {
      if (!session.current?.isTapMode()) session.current?.cancel();
    };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('blur', blur);
    return () => {
      mounted = false;
      if (access) access.onchange = null;
      session.current?.cancel(true);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    if (disabled) session.current?.cancel();
  }, [disabled]);

  function begin(tapMode = false) {
    const Provider = recognitionProvider();
    const hasWhisper = Boolean(handlers.current.onTranscribeAudio);
    if (disabled || session.current || (!Provider && !hasWhisper) || mode === 'review') return;
    window.speechSynthesis?.cancel();

    const recognition = Provider ? new Provider() : null;
    if (recognition) {
      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = true;
    }

    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    const chunks: BlobPart[] = [];
    let recorderMime = 'audio/webm';
    let started: number | undefined;
    let stopped: number | undefined;
    let released = false;
    let finalText = '';
    let interimText = '';
    let confidence: number | undefined;
    let finishingTimer: number | undefined;
    let clock: number | undefined;
    let limit: number | undefined;
    let speechFailedWithFallbackableError = false;

    const active = () => session.current === current;

    function stopTracks() {
      stream?.getTracks().forEach((track) => track.stop());
      stream = undefined;
    }

    function stopRecorder(): Promise<Blob | null> {
      return new Promise((resolve) => {
        if (!recorder || recorder.state !== 'recording') {
          stopTracks();
          resolve(chunks.length ? new Blob(chunks, { type: recorderMime }) : null);
          return;
        }
        const rec = recorder;
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          clearTimeout(fallbackTimer);
          stopTracks();
          resolve(chunks.length ? new Blob(chunks, { type: recorderMime }) : null);
        };
        const fallbackTimer = window.setTimeout(done, 300);
        rec.onstop = done;
        try {
          rec.stop();
        } catch {
          done();
        }
      });
    }

    function clearSpeechHandlers() {
      if (!recognition) return;
      recognition.onresult = null;
      recognition.onend = null;
      recognition.onerror = null;
      recognition.onstart = null;
    }

    async function transcribeFallback(seconds: number) {
      const transcribe = handlers.current.onTranscribeAudio;
      if (!transcribe) return false;
      const blob = await stopRecorder();
      if (!blob || blob.size < 400) return false;
      setMode('processing');
      setMessage('Transcribing audio with Groq Whisper…');
      try {
        const text = await transcribe(blob);
        if (!active()) return true;
        session.current = null;
        setTapActive(false);
        setBeamStream(null);
        handlers.current.onAttempt(seconds, false);
        setMessage('');
        setTranscript('');
        setMode('idle');
        handlers.current.onTranscript(text, 0.9);
        return true;
      } catch (err) {
        if (!active()) return true;
        session.current = null;
        setTapActive(false);
        setBeamStream(null);
        handlers.current.onAttempt(seconds, true);
        setTranscript('');
        setMode('error');
        setMessage(err instanceof Error ? err.message : 'Audio transcription failed. Retry or type below.');
        return true;
      }
    }

    function finish(failure?: string, silent = false, allowFallback = true) {
      if (!active()) return;
      clearTimeout(limit);
      clearTimeout(finishingTimer);
      clearInterval(clock);
      clearSpeechHandlers();

      const seconds =
        started === undefined
          ? 0
          : Math.min(maxSeconds, ((stopped ?? performance.now()) - started) / 1000);

      const bestText = (finalText || interimText).trim();

      if (
        !silent &&
        allowFallback &&
        (speechFailedWithFallbackableError || (!recognition && !failure)) &&
        !bestText &&
        handlers.current.onTranscribeAudio &&
        chunks.length > 0
      ) {
        try {
          recognition?.abort();
        } catch {}
        void transcribeFallback(seconds).then((handled) => {
          if (!handled && active()) {
            session.current = null;
            setTapActive(false);
            setBeamStream(null);
            const problem = failure || errors['no-speech'];
            handlers.current.onAttempt(seconds, true);
            setMessage(problem);
            setTranscript('');
            setMode('error');
          }
        });
        return;
      }

      session.current = null;
      setTapActive(false);
      try {
        recognition?.abort();
      } catch {
        /* The browser may already have ended the session. */
      }
      stopTracks();
      void stopRecorder();
      if (silent) return;
      setBeamStream(null);

      const problem =
        failure ||
        (!bestText
          ? errors['no-speech']
          : confidence !== undefined && confidence < threshold
            ? noiseMessage
            : '');
      handlers.current.onAttempt(seconds, Boolean(problem));
      setMessage(problem);

      if (problem) {
        setTranscript('');
        setMode('error');
      } else if (confidence === undefined && recognition) {
        setTranscript(bestText);
        setMode('review');
      } else {
        setMode('idle');
        setTranscript('');
        handlers.current.onTranscript(bestText, confidence ?? 0.9);
      }
    }

    function release() {
      if (!active() || released) return;
      released = true;
      stopped = performance.now();
      clearInterval(clock);
      clearTimeout(limit);

      if (started === undefined) {
        finish('Recording ended before the mic was ready. Hold again or use Tap to speak.');
        return;
      }

      navigator.vibrate?.(20);
      setMode('processing');

      if (!recognition) {
        // Whisper-only path
        void transcribeFallback(Math.min(maxSeconds, (stopped - started) / 1000)).then((handled) => {
          if (!handled) finish(errors['no-speech']);
        });
        return;
      }

      // Stop tracks only after we know whether Whisper fallback is needed, OR stop recognition first
      // and give the speech engine up to 4s to flush its final result.
      if (!handlers.current.onTranscribeAudio) {
        void stopRecorder();
      }
      finishingTimer = window.setTimeout(
        () => finish('The speech service timed out. Try again or type your update.'),
        4000,
      );
      try {
        recognition.stop();
      } catch {
        finish('The speech service stopped unexpectedly. Please retry.');
      }
    }

    const current: Session = {
      release,
      cancel: (silent) => finish('Recording cancelled. Hold again or tap to retry.', silent, false),
      isTapMode: () => tapMode,
    };
    session.current = current;
    setTapActive(tapMode);
    setElapsed(0);
    setTranscript('');
    setMessage('');
    setMode('starting');
    limit = window.setTimeout(release, maxSeconds * 1000);

    if (recognition) {
      recognition.onstart = () => {
        if (!active() || released) return;
        started = performance.now();
        setPermission('granted');
        setMode('listening');
        navigator.vibrate?.(20);
        clock = window.setInterval(
          () => setElapsed(Math.min(maxSeconds, Math.floor((performance.now() - started!) / 1000))),
          200,
        );
      };

      recognition.onresult = (event) => {
        if (!active()) return;
        const segments = Array.from(event.results);
        const finals: string[] = [];
        const interims: string[] = [];
        const scores: Array<number | undefined> = [];

        for (const result of segments) {
          const piece = result[0]?.transcript.trim();
          if (!piece) continue;
          if (result.isFinal) {
            finals.push(piece);
            scores.push(result[0]?.confidence);
          } else {
            interims.push(piece);
          }
        }

        finalText = finals.join(' ');
        interimText = [finalText, ...interims].filter(Boolean).join(' ');

        const known = scores.filter(
          (score): score is number => typeof score === 'number' && score > 0 && score <= 1,
        );
        const lowest = known.length ? Math.min(...known) : undefined;
        confidence =
          (scores.length > 0 && known.length === scores.length) ||
          (lowest !== undefined && lowest < threshold)
            ? lowest
            : undefined;

        setTranscript(interimText);
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed') setPermission('denied');
        if (
          ['network', 'service-not-allowed', 'language-not-supported'].includes(event.error) &&
          handlers.current.onTranscribeAudio
        ) {
          speechFailedWithFallbackableError = true;
        }
        finish(
          errors[event.error] ?? 'Speech recognition failed. Hold again to retry or type the repair.',
        );
      };

      recognition.onend = () => finish();
    }

    async function openMic() {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const device = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (!active() || released) {
            device.getTracks().forEach((track) => track.stop());
            return;
          }
          stream = device;
          setBeamStream(device);
          try {
            if (typeof MediaRecorder !== 'undefined') {
              recorder = new MediaRecorder(device);
              recorderMime = recorder.mimeType || 'audio/webm';
              recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
              };
              recorder.start(250);
            }
          } catch {
            /* Recognition and metering can use the authorized stream. */
          }
        }
        if (!active() || released) return;
        if (recognition) {
          recognition.start();
        } else {
          // Whisper-only browser fallback (no Web Speech API)
          started = performance.now();
          setPermission('granted');
          setMode('listening');
          navigator.vibrate?.(20);
          clock = window.setInterval(
            () => setElapsed(Math.min(maxSeconds, Math.floor((performance.now() - started!) / 1000))),
            200,
          );
        }
      } catch (error) {
        if (!active()) return;
        const denied = error instanceof DOMException && error.name === 'NotAllowedError';
        if (denied) setPermission('denied');
        finish(denied ? errors['not-allowed'] : errors['audio-capture']);
      }
    }
    void openMic();
  }

  const listening = mode === 'listening';
  const busy = mode === 'starting' || listening;
  const remaining = Math.max(0, maxSeconds - elapsed);
  const label =
    mode === 'starting'
      ? 'Opening mic…'
      : listening
        ? `Listening · ${elapsed}s / ${maxSeconds}s`
        : mode === 'processing'
          ? 'Processing speech…'
          : mode === 'error'
            ? 'Hold to retry'
            : 'Hold to speak';

  const statusText =
    supported === false
      ? 'Voice recognition is unavailable in this browser. Type your repair below.'
      : mode === 'review'
        ? 'Check the transcript. The browser could not establish a reliable confidence score.'
        : message ||
          (listening
            ? tapActive
              ? `Listening (${remaining}s left). Tap Stop when done.`
              : `Listening (${remaining}s left). Release to finish.`
            : '');

  return (
    <section className="bb-voice-capture" aria-label="Mechanic voice capture">
      {instruction && (
        <p className="bb-voice-instruction">
          <strong>{instruction}</strong>
        </p>
      )}

      <div className="bb-voice-stage">
        <SunsetBeam stream={listening ? beamStream : null} processing={mode === 'processing'}>
          <button
            ref={mic}
            type="button"
            className="bb-mic-button"
            aria-label={label}
            aria-pressed={busy}
            disabled={disabled || supported === false || mode === 'processing' || mode === 'review'}
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              try {
                event.currentTarget.setPointerCapture(event.pointerId);
              } catch {}
              begin(false);
            }}
            onPointerUp={(event) => {
              if (event.isPrimary && !session.current?.isTapMode()) session.current?.release();
            }}
            onPointerCancel={() => {
              if (!session.current?.isTapMode()) session.current?.cancel();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') session.current?.cancel();
              if (event.key !== ' ' && event.key !== 'Enter') return;
              event.preventDefault();
              if (!event.repeat) begin(false);
            }}
            onKeyUp={(event) => {
              if ((event.key === ' ' || event.key === 'Enter') && !session.current?.isTapMode()) {
                event.preventDefault();
                session.current?.release();
              }
            }}
            onBlur={() => {
              if (busy && !session.current?.isTapMode()) session.current?.cancel();
            }}
          >
            {mode === 'error' ? (
              <MicOff size={26} aria-hidden="true" />
            ) : (
              <Mic size={26} aria-hidden="true" />
            )}
            <span>{label}</span>
          </button>
        </SunsetBeam>

        <div className="bb-voice-alt-controls">
          {!busy && mode !== 'processing' && mode !== 'review' && (
            <button
              type="button"
              className="secondary bb-tap-toggle"
              disabled={disabled || supported === false}
              onClick={() => begin(true)}
            >
              {mode === 'error' ? <RotateCcw size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
              <span>{mode === 'error' ? 'Tap to retry' : 'Tap to speak'}</span>
            </button>
          )}
          {busy && tapActive && (
            <button
              type="button"
              className="bb-stop-button"
              onClick={() => session.current?.release()}
            >
              <Square size={15} aria-hidden="true" />
              <span>Stop recording</span>
            </button>
          )}
          {busy && (
            <button
              type="button"
              className="secondary"
              onClick={() => session.current?.cancel()}
            >
              <X size={15} aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}
        </div>
      </div>

      <p className="bb-voice-meta">
        Mic permission · {permission === 'prompt' ? 'ask on use' : permission} &nbsp;·&nbsp; {maxSeconds}-second limit
      </p>

      <div role="status" aria-live="polite" className="bb-voice-feedback">
        {statusText}
      </div>

      {transcript && mode !== 'review' && <p className="bb-live-text">{transcript}</p>}

      {mode === 'review' && (
        <div className="bb-transcript-review">
          <label>
            Review what was heard
            <textarea
              maxLength={2000}
              rows={3}
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
            />
          </label>
          <div className="bb-review-actions">
            <button
              type="button"
              disabled={disabled || !transcript.trim()}
              onClick={() => {
                handlers.current.onTranscript(transcript.trim());
                setTranscript('');
                setMode('idle');
              }}
            >
              Use this transcript
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setTranscript('');
                setMode('idle');
              }}
            >
              Discard
            </button>
          </div>
        </div>
      )}

      <small className="bb-voice-hint">
        Hold the button (or Space/Enter), or use Tap to speak.
      </small>
    </section>
  );
}
