"use client";
import SunsetBeam from "./SunsetBeam";

import { useEffect, useRef, useState } from "react";

type VoiceProps = {
  lang: string;
  threshold: number;
  onTranscript: (text: string, confidence?: number) => void;
  onAttempt: (seconds: number, failed: boolean) => void;
  disabled?: boolean;
  instruction?: string;
};
type SpeechResult = { isFinal: boolean; 0: { transcript: string; confidence?: number } };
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
const noiseMessage = "Awaaz saaf nahi aayi, phir se bolo.";
const errors: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in browser settings or type your update.",
  "service-not-allowed": "Speech recognition is blocked by this browser. Type your update below.",
  "no-speech": "No speech detected. Hold the mic until you finish speaking.",
  network: "The speech service could not connect. Retry or type your update below.",
  "audio-capture": "No working microphone found. Check your input device or type your update.",
  "language-not-supported": "This device does not recognise the selected language. Try another language in Settings.",
};
type Session = {
  release(): void;
  cancel(silent?: boolean): void;
};
const maxSeconds = 20;

export default function Voice({ lang, threshold, onTranscript, onAttempt, disabled, instruction }: VoiceProps) {
  const [mode, setMode] = useState<"idle" | "starting" | "listening" | "processing" | "review" | "error">("idle");
  const [beamStream,setBeamStream] = useState<MediaStream|null>(null);
  const [message, setMessage] = useState("");
  const [transcript, setTranscript] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [permission, setPermission] = useState("unknown");
  const [supported, setSupported] = useState<boolean | null>(null);
  const session = useRef<Session | null>(null);
  const mic = useRef<HTMLButtonElement>(null);
  const handlers = useRef({ onAttempt, onTranscript });
  useEffect(() => { handlers.current = { onAttempt, onTranscript }; }, [onAttempt, onTranscript]);
  useEffect(() => {
    let mounted = true;
    let access: PermissionStatus | undefined;
    queueMicrotask(() => { if (mounted) setSupported(Boolean(recognitionProvider())); });
    navigator.permissions?.query({ name: "microphone" as PermissionName }).then(status => {
      if (!mounted) return;
      access = status;
      setPermission(status.state);
      status.onchange = () => setPermission(status.state);
    }).catch(() => {});
    const hidden = () => { if (document.hidden) session.current?.cancel(); };
    const blur = () => session.current?.cancel();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", blur);
    return () => {
      mounted = false;
      if (access) access.onchange = null;
      session.current?.cancel(true);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useEffect(() => { if (disabled) session.current?.cancel(); }, [disabled]);

  function begin() {
    const Provider = recognitionProvider();
    if (disabled || session.current || !Provider || mode === "review") return;
    window.speechSynthesis?.cancel();
    const recognition = new Provider();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = true;
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let started: number | undefined;
    let stopped: number | undefined;
    let released = false;
    let text = "";
    let confidence: number | undefined;
    let finishingTimer: number | undefined;
    let clock: number | undefined;
    let limit: number | undefined;
    const active = () => session.current === current;

    function closeAudio() {
      if (recorder?.state === "recording") recorder.stop();
      stream?.getTracks().forEach(track => track.stop());
      stream = undefined;
    }
    function finish(failure?: string, silent = false) {
      if (!active()) return;
      session.current = null;
      clearTimeout(limit);
      clearTimeout(finishingTimer);
      clearInterval(clock);
      recognition.onresult = recognition.onend = recognition.onerror = recognition.onstart = null;
      try { recognition.abort(); } catch { /* The browser may already have ended the session. */ }
      closeAudio();
      if (silent) return;
      setBeamStream(null);
      const seconds = started === undefined ? 0 : Math.min(maxSeconds, ((stopped ?? performance.now()) - started) / 1000);
      const problem = failure || (!text ? errors["no-speech"] : confidence !== undefined && confidence < threshold ? noiseMessage : "");
      handlers.current.onAttempt(seconds, Boolean(problem));
      setMessage(problem);
      if (problem) {
        setTranscript("");
        setMode("error");
      } else if (confidence === undefined) {
        setTranscript(text);
        setMode("review");
      } else {
        setMode("idle");
        setTranscript("");
        handlers.current.onTranscript(text, confidence);
      }
    }
    function release() {
      if (!active() || released) return;
      released = true;
      stopped = performance.now();
      clearInterval(clock);
      clearTimeout(limit);
      closeAudio();
      if (started === undefined) { finish("Recording ended before the mic was ready. Hold again and wait for Listening."); return; }
      navigator.vibrate?.(20);
      setMode("processing");
      finishingTimer = window.setTimeout(() => finish("The speech service timed out. Try again or type your update."), 4000);
      try { recognition.stop(); } catch { finish("The speech service stopped unexpectedly. Please retry."); }
    }
    const current: Session = { release, cancel: silent => finish("Recording cancelled. Hold again to retry.", silent) };
    session.current = current;
    setElapsed(0);
    setTranscript("");
    setMessage("");
    setMode("starting");
    limit = window.setTimeout(release, maxSeconds * 1000);
    recognition.onstart = () => {
      if (!active() || released) return;
      started = performance.now();
      setPermission("granted");
      setMode("listening");
      navigator.vibrate?.(20);
      clock = window.setInterval(() => setElapsed(Math.min(maxSeconds, Math.floor((performance.now() - started!) / 1000))), 200);
    };
    recognition.onresult = event => {
      if (!active()) return;
      const segments = Array.from(event.results);
      text = segments.map(result => result[0]?.transcript.trim()).filter(Boolean).join(" ");
      // Some engines report 0 for an unavailable score. Require transcript review for those results.
      const scores = segments.map(result => result.isFinal ? result[0]?.confidence : undefined);
      const known = scores.filter((score): score is number => typeof score === "number" && score > 0 && score <= 1);
      const lowest = known.length ? Math.min(...known) : undefined;
      confidence = known.length === scores.length || (lowest !== undefined && lowest < threshold) ? lowest : undefined;
      setTranscript(text);
    };
    recognition.onerror = event => {
      if (event.error === "not-allowed") setPermission("denied");
      finish(errors[event.error] ?? "Speech recognition failed. Hold again to retry or type the repair.");
    };
    recognition.onend = () => finish();

    async function openMic() {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const device = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (!active() || released) { device.getTracks().forEach(track => track.stop()); return; }
          stream = device;
          setBeamStream(device);
          // No data handler, object URL or upload. The short-lived recorder discards its chunks.
          try {
            if (typeof MediaRecorder !== "undefined") recorder = new MediaRecorder(device);
            recorder?.start(250);
          } catch { /* Recognition and metering can use the authorized stream. */ }
        }
        if (active() && !released) recognition.start();
      } catch (error) {
        if (!active()) return;
        const denied = error instanceof DOMException && error.name === "NotAllowedError";
        if (denied) setPermission("denied");
        finish(denied ? errors["not-allowed"] : errors["audio-capture"]);
      }
    }
    void openMic();
  }
  const listening = mode === "listening";
  const busy = mode === "starting" || listening;
  const label = mode === "starting" ? "Opening mic…" : listening ? `Listening · ${elapsed}s / 20s` : mode === "processing" ? "Processing speech…" : mode === "error" ? "Hold to retry" : "Hold to speak";
  return <section className="bb-voice-capture" aria-label="Mechanic voice capture">
    {instruction && <p className="bb-voice-instruction"><strong>{instruction}</strong></p>}
    <SunsetBeam stream={listening?beamStream:null} processing={mode==="processing"}><button ref={mic} type="button" className="bb-mic-button" aria-label={label} aria-pressed={busy}
      disabled={disabled || supported === false || mode === "processing" || mode === "review"}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        begin();
      }}
      onPointerUp={event => { if (event.isPrimary) session.current?.release(); }}
      onPointerCancel={() => session.current?.cancel()}
      onLostPointerCapture={() => { if (mode === "starting" || listening) session.current?.release(); }}
      onKeyDown={event => {
        if (event.key === "Escape") session.current?.cancel();
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (!event.repeat) begin();
      }}
      onKeyUp={event => {
        if (event.key === " " || event.key === "Enter") { event.preventDefault(); session.current?.release(); }
      }}
      onBlur={() => { if (busy) session.current?.cancel(); }}>
      <svg width="29" height="29" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>
      <span>{label}</span>
    </button></SunsetBeam>
    <p className="bb-voice-meta">Mic permission · {permission === "prompt" ? "ask on use" : permission} &nbsp;·&nbsp; 20-second limit</p>
    <div role="status" aria-live="polite" className="bb-voice-feedback">
      {supported === false ? "Voice recognition is unavailable in this browser. Type your repair below." :
        mode === "review" ? "Check the transcript. The browser could not establish a reliable confidence score." :
        message || (listening ? "Listening now. Release to finish." : "")}
    </div>
    {transcript && mode !== "review" && <p className="bb-live-text">{transcript}</p>}
    {mode === "review" && <div className="bb-transcript-review">
      <label>Review what was heard<textarea maxLength={2000} value={transcript} onChange={event => setTranscript(event.target.value)} /></label>
      <button type="button" disabled={disabled || !transcript.trim()} onClick={() => {
        handlers.current.onTranscript(transcript.trim()); setTranscript(""); setMode("idle");
      }}>Use this transcript</button>
      <button type="button" onClick={() => { setTranscript(""); setMode("idle"); }}>Discard</button>
    </div>}
    <small>Hold the button or hold Space or Enter. Browser speech recognition may use an online service.</small>
    <style>{`
      .bb-voice-capture{display:grid;justify-items:center;gap:9px;text-align:center;padding:18px 10px}
      .bb-voice-capture p{margin:0}.bb-voice-capture .bb-mic-button{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:70px;min-width:188px;padding:14px 24px;color:#29231d;background:#ffbe4b;border:2px solid #67450d;border-radius:18px;font:inherit;font-weight:750;cursor:pointer;user-select:none;touch-action:none;-webkit-touch-callout:none}
      .bb-mic-button[aria-pressed=true]{outline:4px solid #e3ac55;outline-offset:3px}.bb-mic-button:disabled{opacity:.65;cursor:default}
      .bb-voice-capture .bb-voice-meta,.bb-voice-capture small{font-size:.79rem;line-height:1.45}.bb-voice-feedback:empty{display:none}
      .bb-live-text{font-style:italic;overflow-wrap:anywhere}.bb-transcript-review{width:min(420px,100%);display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.bb-transcript-review label,.bb-transcript-review textarea{width:100%}.bb-transcript-review textarea{display:block;margin-top:5px}
    `}</style>
  </section>;
}
