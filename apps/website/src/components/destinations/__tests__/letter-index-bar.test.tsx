import { fireEvent, render, screen } from "@testing-library/react";

import { LetterIndexBar } from "../letter-index-bar";

/**
 * The Arabic destinations index must read right-to-left, starting with "ا",
 * and must never rotate the letter glyphs themselves (rotating an Arabic
 * letter 180° renders it upside down).
 */

const arabicTranslations = {
  jumpTo: "انتقل إلى",
  ariaLabel: "الوجهات حسب الحرف",
};

function renderBar(locale: string, onLetterClick = jest.fn()) {
  render(
    <LetterIndexBar
      locale={locale}
      activeLetter={null}
      onLetterClick={onLetterClick}
      availableLetters={locale === "ar" ? ["ا", "ب", "ج"] : ["A", "B", "C"]}
      translations={arabicTranslations}
    />
  );
  return onLetterClick;
}

describe("LetterIndexBar RTL", () => {
  it("sets the bar direction from the locale instead of reversing the row twice", () => {
    const { container } = render(
      <LetterIndexBar
        locale="ar"
        activeLetter={null}
        onLetterClick={jest.fn()}
        availableLetters={["ا"]}
        translations={arabicTranslations}
      />
    );

    const nav = container.querySelector("nav");
    expect(nav).toHaveAttribute("dir", "rtl");
    // A flex row inside dir=rtl already lays out right-to-left; adding
    // flex-row-reverse would flip it back to left-to-right.
    expect(nav?.className).not.toContain("flex-row-reverse");
  });

  it("keeps Arabic glyphs upright", () => {
    const { container } = render(
      <LetterIndexBar
        locale="ar"
        activeLetter={null}
        onLetterClick={jest.fn()}
        availableLetters={["ا"]}
        translations={arabicTranslations}
      />
    );

    container.querySelectorAll("button, span").forEach(el => {
      expect(el.className).not.toContain("rotate-180");
    });
  });

  it("renders the Arabic alphabet in its natural order starting with alef", () => {
    renderBar("ar");

    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveTextContent("ا");
    expect(buttons[1]).toHaveTextContent("ب");
    expect(buttons[2]).toHaveTextContent("ت");
  });

  it("keeps the Latin bar in LTR order for the other locales", () => {
    const { container } = render(
      <LetterIndexBar
        locale="en"
        activeLetter={null}
        onLetterClick={jest.fn()}
        availableLetters={["A", "B"]}
        translations={{
          jumpTo: "Jump to",
          ariaLabel: "Destinations by letter",
        }}
      />
    );

    expect(container.querySelector("nav")).toHaveAttribute("dir", "ltr");
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveTextContent("A");
  });

  it("moves towards the start of the alphabet on ArrowRight in RTL", () => {
    const onLetterClick = jest.fn();
    render(
      <LetterIndexBar
        locale="ar"
        activeLetter="ب"
        onLetterClick={onLetterClick}
        availableLetters={["ا", "ب", "ت"]}
        translations={arabicTranslations}
      />
    );

    // index 1 is "ب"; ArrowRight moves to index 0 ("ا") because the bar reads RTL
    fireEvent.keyDown(screen.getAllByRole("button")[1], { key: "ArrowRight" });
    expect(onLetterClick).toHaveBeenCalledWith("ا");
  });
});

describe("LetterIndexBar centring", () => {
  it.each(["en", "ar"])(
    "centres the letter row in %s with direction-agnostic auto margins",
    locale => {
      const { container } = render(
        <LetterIndexBar
          locale={locale}
          activeLetter={null}
          onLetterClick={jest.fn()}
          availableLetters={locale === "ar" ? ["ا"] : ["A"]}
          translations={arabicTranslations}
        />
      );

      const nav = container.querySelector("nav");
      const row = nav?.firstElementChild as HTMLElement;

      // Auto inline margins centre a max-content row in LTR and RTL alike;
      // left/right offsets would flip with the direction.
      expect(row.className).toContain("mx-auto");
      expect(row.className).toContain("w-max");
      expect(row.className).toContain("flex");
      // The scroll container itself must not pad or lay out the letters, or the
      // row cannot be centred as a whole.
      expect(nav?.className).toContain("overflow-x-auto");
      expect(nav?.className).not.toContain("px-4");
    }
  );
});

describe("LetterIndexBar sticky behaviour", () => {
  const originalResizeObserver = global.ResizeObserver;

  afterEach(() => {
    global.ResizeObserver = originalResizeObserver;
    document.documentElement.style.removeProperty("--letter-index-bar-height");
  });

  it("pins to the top of the viewport instead of leaving a gap above it", () => {
    const { container } = render(
      <LetterIndexBar
        locale="en"
        activeLetter={null}
        onLetterClick={jest.fn()}
        availableLetters={["A"]}
        translations={{
          jumpTo: "Jump to",
          ariaLabel: "Destinations by letter",
        }}
      />
    );

    const nav = container.querySelector("nav");
    expect(nav?.className).toContain("sticky");
    expect(nav?.className).toContain("top-0");
    expect(nav?.className).not.toContain("top-16");
  });

  it("publishes its measured height so anchors can clear it", () => {
    let trigger: (() => void) | undefined;
    global.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        trigger = () => callback([], this as unknown as ResizeObserver);
      }
      observe = jest.fn();
      unobserve = jest.fn();
      disconnect = jest.fn();
    } as unknown as typeof ResizeObserver;

    const { container } = render(
      <LetterIndexBar
        locale="ar"
        activeLetter={null}
        onLetterClick={jest.fn()}
        availableLetters={["ا"]}
        translations={{ jumpTo: "انتقل إلى", ariaLabel: "الوجهات حسب الحرف" }}
      />
    );

    const nav = container.querySelector("nav") as HTMLElement;
    nav.getBoundingClientRect = () =>
      ({ height: 57, top: 0, bottom: 57 }) as DOMRect;

    trigger?.();

    expect(
      document.documentElement.style.getPropertyValue(
        "--letter-index-bar-height"
      )
    ).toBe("57px");
  });
});

/**
 * The index is a list of letters, not prose. A browser or extension
 * translation used to rewrite it: the Arabic conjunction "و" is a word on its
 * own, so it came back as "And" and other letters came back transliterated,
 * leaving a bar whose chips no longer named the letter their group is filed
 * under.
 */
describe("LetterIndexBar is not translatable", () => {
  it("marks the bar and its chips as letters the browser must not translate", () => {
    const { container } = render(
      <LetterIndexBar
        locale="ar"
        activeLetter={null}
        onLetterClick={jest.fn()}
        availableLetters={["ا", "و"]}
        translations={arabicTranslations}
      />
    );

    const nav = container.querySelector("nav") as HTMLElement;
    expect(nav).toHaveAttribute("translate", "no");
    expect(nav).toHaveAttribute("lang", "ar");
    expect(nav.className).toContain("notranslate");

    // Every chip renders exactly one character from the Arabic index, so a
    // translated word such as "And" cannot stand where a letter belongs.
    const chips = Array.from(nav.querySelectorAll("button")).map(button =>
      (button.textContent ?? "").trim()
    );
    expect(chips).toContain("و");
    chips.forEach(chip => {
      expect(chip).toHaveLength(1);
      expect(chip).not.toMatch(/[A-Za-z\s]/);
    });
  });
});
