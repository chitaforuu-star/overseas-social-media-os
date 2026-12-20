"use client";

import {
  createContext,
  useContext,
  useMemo,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { localeLabel } from "@/lib/translations";
import type { BilingualText } from "@/lib/translations";
import type { Locale } from "@/lib/os-types";

const STORAGE_KEY = "os_locale_v1";
const CHANGE_EVENT = "os-locale-change";

function readLocale(): Locale {
  return window.localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "zh";
}

function subscribeLocale(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

type LanguageContextValue = {
  locale: Locale;
  setLocale: (value: Locale) => void;
  pick: (value: BilingualText) => string;
  dual: (value: BilingualText) => { primary: string; secondary: string };
  labels: typeof localeLabel;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeLocale, readLocale, (): Locale => "zh");
  useEffect(() => { document.documentElement.lang = locale === "zh" ? "zh-CN" : "en"; }, [locale]);

  const value = useMemo<LanguageContextValue>(() => {
    return {
      locale,
      setLocale: (value) => {
        window.localStorage.setItem(STORAGE_KEY, value);
        window.dispatchEvent(new Event(CHANGE_EVENT));
      },
      pick: (text) => (locale === "zh" ? text.zh : text.en),
      dual: (text) =>
        locale === "zh"
          ? { primary: text.zh, secondary: text.en }
          : { primary: text.en, secondary: text.zh },
      labels: localeLabel,
    };
  }, [locale]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }
  return context;
}
