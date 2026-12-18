import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";

import { LetterIndexBar } from "../letter-index-bar";

type LetterIndexBarProps = ComponentProps<typeof LetterIndexBar>;

const buildProps = (
  overrides: Partial<LetterIndexBarProps> = {}
): LetterIndexBarProps => ({
  locale: "en",
  activeLetter: null,
  onLetterClick: jest.fn(),
  availableLetters: ["A", "B", "C"],
  translations: { jumpTo: "Jump to" },
  ...overrides,
});

const LATIN_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

describe("LetterIndexBar", () => {
  it("renders every Latin letter, disabling letters without destinations", () => {
    render(<LetterIndexBar {...buildProps()} />);

    for (const letter of LATIN_LETTERS) {
      expect(
        screen.getByRole("button", { name: `Jump to ${letter}` })
      ).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Jump to B" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Jump to D" })).toBeDisabled();
    expect(screen.getByText("#")).toBeInTheDocument();
  });

  it("marks the active letter with aria-current", () => {
    render(<LetterIndexBar {...buildProps({ activeLetter: "B" })} />);

    expect(screen.getByRole("button", { name: "Jump to B" })).toHaveAttribute(
      "aria-current",
      "location"
    );
    expect(
      screen.getByRole("button", { name: "Jump to A" })
    ).not.toHaveAttribute("aria-current");
  });

  it("clicks only letters that have destinations", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "Jump to A" }));
    expect(props.onLetterClick).toHaveBeenCalledWith("A");
  });

  it("ignores clicks on letters without destinations", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "Jump to D" }));
    expect(props.onLetterClick).not.toHaveBeenCalled();
  });

  it("moves to the next letter with ArrowRight in LTR", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to A" }), {
      key: "ArrowRight",
    });
    expect(props.onLetterClick).toHaveBeenCalledWith("B");
  });

  it("moves to the previous letter with ArrowLeft in LTR", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to C" }), {
      key: "ArrowLeft",
    });
    expect(props.onLetterClick).toHaveBeenCalledWith("B");
  });

  it("stops at the last letter with ArrowRight", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to Z" }), {
      key: "ArrowRight",
    });
    expect(props.onLetterClick).not.toHaveBeenCalled();
  });

  it("stops at the first letter with ArrowLeft", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to A" }), {
      key: "ArrowLeft",
    });
    expect(props.onLetterClick).not.toHaveBeenCalled();
  });

  it("does not navigate to a letter without destinations", () => {
    const props = buildProps({ availableLetters: ["A", "C"] });
    render(<LetterIndexBar {...props} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to A" }), {
      key: "ArrowRight",
    });
    expect(props.onLetterClick).not.toHaveBeenCalled();
  });

  it("activates the focused letter with Enter and Space", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to A" }), {
      key: "Enter",
    });
    expect(props.onLetterClick).toHaveBeenCalledWith("A");

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to A" }), {
      key: " ",
    });
    expect(props.onLetterClick).toHaveBeenCalledWith("A");
  });

  it("ignores unrelated keys", () => {
    const props = buildProps();
    render(<LetterIndexBar {...props} />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to A" }), {
      key: "Home",
    });
    expect(props.onLetterClick).not.toHaveBeenCalled();
  });

  it("renders Arabic letters with reversed arrow navigation in RTL", () => {
    const props = buildProps({
      locale: "ar",
      availableLetters: ["ا", "ب", "ت"],
    });
    render(<LetterIndexBar {...props} />);

    expect(screen.getByRole("navigation").style.direction).toBe("rtl");
    expect(
      screen.getByRole("button", { name: "Jump to ب" })
    ).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to ت" }), {
      key: "ArrowRight",
    });
    expect(props.onLetterClick).toHaveBeenLastCalledWith("ب");

    fireEvent.keyDown(screen.getByRole("button", { name: "Jump to ا" }), {
      key: "ArrowLeft",
    });
    expect(props.onLetterClick).toHaveBeenLastCalledWith("ب");
  });

  it("renders Hebrew letters for the he locale", () => {
    render(<LetterIndexBar {...buildProps({ locale: "he" })} />);

    expect(
      screen.getByRole("button", { name: "Jump to א" })
    ).toBeInTheDocument();
  });
});
