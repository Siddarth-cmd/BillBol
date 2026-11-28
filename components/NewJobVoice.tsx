"use client";

import { useState } from "react";
import type { Vehicle } from "../lib/engine";
import Voice from "./Voice";

type Fields = Partial<Vehicle>;
type Field = keyof Pick<Vehicle, "customer" | "model" | "manufacturer" | "registration" | "phone" | "mechanic" | "category" | "odometer" | "complaint">;
const labels: Record<Field, string> = {
  customer: "Customer", model: "Model", manufacturer: "Manufacturer", registration: "Registration",
  phone: "Mobile", mechanic: "Mechanic", category: "Category", odometer: "Odometer", complaint: "Complaint",
};
const keywords: Record<string, Field> = {
  "customer name": "customer", customer: "customer", "ग्राहक": "customer", "ग्राहक का नाम": "customer",
  model: "model", "मॉडल": "model", manufacturer: "manufacturer", brand: "manufacturer",
  registration: "registration", "registration number": "registration", "number plate": "registration",
  "रजिस्ट्रेशन": "registration", mobile: "phone", "mobile number": "phone", phone: "phone",
  mechanic: "mechanic", "मैकेनिक": "mechanic", category: "category", odometer: "odometer", complaint: "complaint",
};
const digits: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
  ek: "1", do: "2", teen: "3", chaar: "4", paanch: "5", एक: "1", दो: "2", तीन: "3", चार: "4", पाँच: "5",
};
const markers = new RegExp("(?<![\\p{L}\\p{N}])(" + Object.keys(keywords).sort((a, b) => b.length - a.length).join("|") + ")(?![\\p{L}\\p{N}])", "giu");

function parseDetails(text: string): Fields {
  const fields: Fields = {};
  const matches = [...text.matchAll(markers)];
  for (const [i, match] of matches.entries()) {
    const key = keywords[match[1].toLowerCase()];
    let value = text.slice(match.index! + match[0].length, matches[i + 1]?.index ?? text.length)
      .replace(/^[\s,:.\-]+|[\s,:.\-]+$/g, "").trim();
    if (!value || fields[key] !== undefined) continue;
    if (["phone", "registration", "odometer"].includes(key)) {
      value = value.toLowerCase().split(/[\s,-]+/u).map(word => digits[word] ?? word).join("").replace(/[०-९]/g, char => String(char.charCodeAt(0) - 2406)).toUpperCase();
    }
    if (key === "category") {
      if (/^(?:bike|motorcycle|बाइक)$/i.test(value)) value = "Motorcycle";
      else if (/^(?:scooter|scooty|स्कूटर)$/i.test(value)) value = "Scooter";
      else continue;
    }
    fields[key] = value;
  }
  return fields;
}

type Props = {
  lang: string;
  threshold: number;
  onDetails: (fields: Fields) => void;
};
export default function NewJobVoice({ lang, threshold, onDetails }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [draft, setDraft] = useState<Fields | null>(null);
  function extract() {
    const values = parseDetails(text);
    if (!Object.keys(values).length) { setStatus("Include a field name before its value, for example “customer Ravi Kumar, model Activa”."); return; }
    setDraft(values);
    setStatus("");
  }
  return <details className="bb-job-voice" onToggle={event => setOpen(event.currentTarget.open)}><summary>Dictate job details</summary>
    <p>Say the field name before each value. For example, “customer Ravi Kumar, manufacturer Honda, model Activa, registration KA09AB1234”.</p>
    {open && <Voice lang={lang} threshold={threshold} disabled={Boolean(draft)} onAttempt={() => {}}
      instruction="Speak customer and vehicle details." onTranscript={value => { setText(value); setDraft(null); setStatus(""); }}/>}
    <label>Details transcript<textarea maxLength={1000} value={text} onChange={event => { setText(event.target.value); setDraft(null); }} /></label>
    <button type="button" onClick={extract} disabled={!text.trim()}>Review spoken details</button>
    <p role="status">{status}</p>
    {draft && <div><strong>Check the fields to apply</strong>
      {Object.entries(draft).map(([key, value]) => <label key={key} style={{display:"block"}}>
        {labels[key as Field]}{key === "category"
          ? <select value={value} onChange={event => setDraft({ ...draft, [key]: event.target.value })}><option>Motorcycle</option><option>Scooter</option></select>
          : <input value={value} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />}
      </label>)}
      <button type="button" onClick={() => {
        onDetails(Object.fromEntries(Object.entries(draft).filter(([, value]) => value.trim())));
        setDraft(null); setText(""); setStatus("Details applied. Check the job form before creating the job.");
      }}>Apply reviewed details</button>
      <button type="button" onClick={() => setDraft(null)}>Discard details</button>
    </div>}
  </details>;
}
