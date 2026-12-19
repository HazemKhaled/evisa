import {
  DirectionProvider,
  PaginationNext,
  PaginationPrevious,
  Table,
  TableHead,
  TableHeader,
  TableRow,
  useDirection,
} from "@repo/ui";
import { render, screen } from "@testing-library/react";

/**
 * Regression tests for RTL layout primitives.
 *
 * The Arabic locale is the only RTL locale, so every physical CSS property
 * (pl/pr/ml/mr/text-left/left/right) that reaches a shared primitive breaks
 * the mirrored layout. These tests pin the logical-property behaviour so the
 * fixes cannot silently regress.
 */

function DirectionProbe(): React.ReactElement {
  const direction = useDirection();
  return <span data-testid="direction">{direction}</span>;
}

describe("DirectionProvider", () => {
  it("publishes rtl to the tree", () => {
    render(
      <DirectionProvider direction="rtl">
        <DirectionProbe />
      </DirectionProvider>
    );

    expect(screen.getByTestId("direction")).toHaveTextContent("rtl");
  });

  it("defaults to ltr for the non-RTL locales", () => {
    render(
      <DirectionProvider direction="ltr">
        <DirectionProbe />
      </DirectionProvider>
    );

    expect(screen.getByTestId("direction")).toHaveTextContent("ltr");
  });
});

describe("Pagination in RTL", () => {
  it("pads the previous link on the inline-start side", () => {
    render(<PaginationPrevious>Previous</PaginationPrevious>);

    const link = screen.getByText("Previous").closest("a");
    expect(link).not.toBeNull();
    expect(link?.className).toContain("ps-2.5");
    expect(link?.className).not.toContain("pl-2.5");
  });

  it("pads the next link on the inline-end side", () => {
    render(<PaginationNext>Next</PaginationNext>);

    const link = screen.getByText("Next").closest("a");
    expect(link).not.toBeNull();
    expect(link?.className).toContain("pe-2.5");
    expect(link?.className).not.toContain("pr-2.5");
  });

  it("mirrors both chevrons", () => {
    const { container } = render(
      <>
        <PaginationPrevious>Previous</PaginationPrevious>
        <PaginationNext>Next</PaginationNext>
      </>
    );

    const chevrons = container.querySelectorAll("svg");
    expect(chevrons).toHaveLength(2);
    chevrons.forEach(chevron => {
      expect(chevron.getAttribute("class")).toContain("rtl:rotate-180");
    });
  });
});

describe("Table in RTL", () => {
  it("aligns header cells to the inline start", () => {
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Destination</TableHead>
          </TableRow>
        </TableHeader>
      </Table>
    );

    const head = screen.getByRole("columnheader", { name: "Destination" });
    expect(head.className).toContain("text-start");
    expect(head.className).not.toContain("text-left");
  });
});
