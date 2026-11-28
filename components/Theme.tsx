"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const preferenceKey = "billbol.appearance.v1";
const eventName = "billbol-appearance-change";
export type Theme = "light" | "dark";
function activeTheme(): Theme {
  try {
    const preference = localStorage.getItem(preferenceKey);
    if (preference === "dark" || preference === "light") return preference;
  } catch { /* The current tab still supports a temporary preference. */ }
  return document.documentElement.dataset.sessionTheme === "dark" || (document.documentElement.dataset.sessionTheme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
}
function subscribe(notify: () => void) {
  const media = matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("storage", notify);
  window.addEventListener(eventName, notify);
  media.addEventListener("change", notify);
  return () => { window.removeEventListener("storage", notify); window.removeEventListener(eventName, notify); media.removeEventListener("change", notify); };
}
export function chooseTheme(value: Theme) {
  document.documentElement.dataset.theme = value;
  document.documentElement.dataset.sessionTheme = value;
  try { localStorage.setItem(preferenceKey, value); } catch {}
  window.dispatchEvent(new Event(eventName));
}
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, activeTheme, () => "light");
}
export function ThemeRuntime() {
  const theme = useTheme();
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  return null;
}
export function ThemeToggle({ showLabel = false }: { showLabel?: boolean }) {
  const theme = useTheme();
  const next = theme === "light" ? "dark" : "light";
  return <button className="os-theme-button" type="button" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} onClick={()=>chooseTheme(next)}>
    {theme === "light" ? <Moon size={18} aria-hidden/> : <Sun size={18} aria-hidden/>}{showLabel && <span>{next === "dark" ? "Dark theme" : "Light theme"}</span>}
  </button>;
}
