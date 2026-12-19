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
