"use client";

import i18next from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import resourcesToBackend from "i18next-resources-to-backend";
import { useEffect, useRef } from "react";
import {
  initReactI18next,
  useTranslation as useTranslationOrg,
} from "react-i18next";

import { getOptions, languages } from "./settings";

const runsOnServerSide = typeof window === "undefined";

// Initialize i18next only once
i18next
  .use(initReactI18next)
  .use(LanguageDetector)
  .use(
    resourcesToBackend(
      (language: string, namespace: string) =>
        import(`../../../public/locales/${language}/${namespace}.json`)
    )
  )
  .init({
    ...getOptions(),
    lng: undefined, // let detect the language on client side
    detection: {
      order: ["path", "htmlTag", "cookie", "navigator"],
      caches: ["cookie"],
    },
    preload: runsOnServerSide ? languages : [],
  });

export function useTranslation(
  lng: string,
  ns = "common",
  options: { keyPrefix?: string } = {}
) {
  // `lng` is passed to react-i18next, not only used by the effect below.
  //
  // Without it the hook reads `i18n.language`, which on the server is whatever
  // the detection order resolved for the *previous* request that touched this
  // module-level instance: none of path/htmlTag/cookie/navigator exists during
  // SSR, so the first render falls back to English and later ones inherit a
  // neighbour's language. Passing the route locale makes every render use the
  // locale it was asked for, on the server and in the browser.
  const ret = useTranslationOrg(ns, { ...options, lng });
  const { i18n } = ret;

  // Use a ref to track if we need to change language
  const prevLngRef = useRef(lng);

  useEffect(() => {
    if (!lng || i18n.resolvedLanguage === lng) return;
    if (prevLngRef.current !== lng) {
      prevLngRef.current = lng;
      void i18n.changeLanguage(lng);
    }
  }, [lng, i18n]);

  return ret;
}
