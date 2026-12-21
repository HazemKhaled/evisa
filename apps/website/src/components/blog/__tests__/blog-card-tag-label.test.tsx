import { render, screen } from "@testing-library/react";
import React from "react";

import { TagBadges } from "../blog-card-components";

jest.mock("@/lib/seo-metadata", () => ({
  resolveTagLinkHref: (tag: string, locale: string, indexable?: string[]) =>
    indexable?.includes(tag) ? `/${locale}/blog/t/${tag}` : null,
}));

describe("TagBadges labels", () => {
  it("prints the stored tag name instead of the slug", () => {
    render(
      <TagBadges
        tags={["indian-passport"]}
        tagLabels={{ "indian-passport": "Indian Passport" }}
        locale="en"
        showTags
        indexableTags={["indian-passport"]}
      />
    );

    expect(screen.getByText("#Indian Passport")).toBeInTheDocument();
    expect(screen.queryByText("#indian-passport")).not.toBeInTheDocument();
  });

  it("keeps the slug as the link target", () => {
    render(
      <TagBadges
        tags={["indian-passport"]}
        tagLabels={{ "indian-passport": "Indian Passport" }}
        locale="ar"
        showTags
        indexableTags={["indian-passport"]}
      />
    );

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/ar/blog/t/indian-passport"
    );
  });

  it("humanizes the slug when the tag has no stored name", () => {
    render(
      <TagBadges
        tags={["visa-free-travel"]}
        tagLabels={{}}
        locale="en"
        showTags
        indexableTags={["visa-free-travel"]}
      />
    );

    expect(screen.getByText("#Visa Free Travel")).toBeInTheDocument();
    expect(screen.queryByText("#visa-free-travel")).not.toBeInTheDocument();
  });

  it("names the tag by its label in the link's accessible name", () => {
    render(
      <TagBadges
        tags={["indian-passport"]}
        tagLabels={{ "indian-passport": "Indian Passport" }}
        locale="en"
        showTags
        indexableTags={["indian-passport"]}
      />
    );

    // No aria-label without a translated template: the visible label is the
    // accessible name, and it is the stored label rather than the slug.
    expect(screen.getByRole("link")).toHaveAccessibleName("#Indian Passport");
  });
});
