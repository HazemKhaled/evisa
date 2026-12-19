"use client";

import { cn } from "@repo/utils";
import { useRef } from "react";

import { getIndexLetterSet, OTHER_LETTER } from "@/lib/utils/index-letter";

interface LetterIndexBarProps {
  locale: string;
  activeLetter: string | null;
  onLetterClick: (letter: string) => void;
  availableLetters: string[];
  translations: {
    jumpTo: string;
    /** Accessible name for the nav landmark. */
    ariaLabel: string;
  };
}

function getLetterSet(locale: string): string[] {
  return getIndexLetterSet(locale);
}

function isRTL(locale: string): boolean {
  return locale === "ar" || locale === "he";
}

export function LetterIndexBar({
  locale,
  activeLetter,
  onLetterClick,
  availableLetters,
  translations,
}: LetterIndexBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const letters = getLetterSet(locale);
  const rtl = isRTL(locale);

  const handleLetterClick = (letter: string) => {
    if (availableLetters.includes(letter)) {
      onLetterClick(letter);
    }
  };

  const handleKeyDown = (
    e: React.KeyboardEvent,
    letter: string,
    index: number
  ) => {
    let newIndex = index;
    if (rtl) {
      if (e.key === "ArrowRight") newIndex = Math.max(0, index - 1);
      else if (e.key === "ArrowLeft")
        newIndex = Math.min(letters.length - 1, index + 1);
    } else {
      if (e.key === "ArrowLeft") newIndex = Math.max(0, index - 1);
      else if (e.key === "ArrowRight")
        newIndex = Math.min(letters.length - 1, index + 1);
    }
    if (newIndex !== index) {
      e.preventDefault();
      const targetLetter = letters[newIndex];
      if (availableLetters.includes(targetLetter)) {
        onLetterClick(targetLetter);
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleLetterClick(letter);
    }
  };

  return (
    <nav
      ref={barRef}
      aria-label={translations.ariaLabel}
      dir={rtl ? "rtl" : "ltr"}
      className={cn(
        "bg-background/80 sticky top-16 z-40 overflow-x-auto border-b backdrop-blur-sm",
        "scrollbar-hide"
      )}
      role="navigation"
    >
      {/*
        The bar centres in every locale without left/right offsets: the inner box is
        max-content wide and its auto inline margins centre it whenever it fits, in LTR
        and RTL alike. When the alphabet is wider than the viewport the margins collapse
        to zero and the row scrolls as one piece from the reading edge.
      */}
      <div className="mx-auto flex w-max items-center gap-1 px-4 py-3">
        {letters.map((letter, index) => {
          const hasCountries = availableLetters.includes(letter);
          const isActive = activeLetter === letter;
          return (
            <button
              key={letter}
              type="button"
              disabled={!hasCountries}
              onClick={() => handleLetterClick(letter)}
              onKeyDown={e => handleKeyDown(e, letter, index)}
              aria-label={`${translations.jumpTo} ${letter}`}
              aria-current={isActive ? "location" : undefined}
              className={cn(
                "flex h-8 w-8 min-w-[2rem] items-center justify-center rounded-md text-sm font-medium transition-all duration-150",
                "focus:ring-primary focus:ring-2 focus:ring-offset-2 focus:outline-none",
                hasCountries
                  ? "text-foreground hover:bg-primary/10 hover:text-primary"
                  : "text-muted-foreground/50 cursor-not-allowed",
                isActive && "bg-primary text-primary-foreground shadow-sm"
              )}
            >
              {letter}
            </button>
          );
        })}
        <button
          type="button"
          disabled={!availableLetters.includes(OTHER_LETTER)}
          onClick={() => onLetterClick(OTHER_LETTER)}
          aria-label={`${translations.jumpTo} ${OTHER_LETTER}`}
          aria-current={activeLetter === OTHER_LETTER ? "location" : undefined}
          className={cn(
            "flex h-8 w-8 min-w-[2rem] items-center justify-center rounded-md text-sm font-medium transition-all duration-150",
            "focus:ring-primary focus:ring-2 focus:ring-offset-2 focus:outline-none",
            availableLetters.includes(OTHER_LETTER)
              ? "text-foreground hover:bg-primary/10 hover:text-primary"
              : "text-muted-foreground/50 cursor-not-allowed",
            activeLetter === OTHER_LETTER &&
              "bg-primary text-primary-foreground shadow-sm"
          )}
        >
          {OTHER_LETTER}
        </button>
      </div>
    </nav>
  );
}
