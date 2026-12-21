import { render, screen } from "@testing-library/react";
import React from "react";

import {
  type BlogCatalogTranslations,
  BlogCatalogView,
} from "../../blog/blog-catalog-client";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => "/en/blog/t/indian-passport",
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock("../../../app/i18n/client", () => ({
  useTranslation: jest.fn(() => ({
    t: (key: string) => key,
  })),
}));

const translations: BlogCatalogTranslations = {
  title: "Travel Blog",
  subtitle: "Stories and guides",
  searchHeading: "Search Results",
  searchPlaceholder: "Search blog posts...",
  emptyState: "Nothing here yet",
  emptySearchTemplate: "No results for __QUERY__",
  tagTitleTemplate: "__TAG__ Travel Posts",
  tagSubtitleTemplate: "Posts about __TAG__",
  destinationTitleTemplate: "__DESTINATION__ Travel Posts",
  destinationSubtitleTemplate: "Posts about __DESTINATION__",
  breadcrumbHome: "Home",
  breadcrumbBlog: "Blog",
  breadcrumbDestinations: "Destinations",
  paginationShowing: "Showing",
  paginationPost: "post",
  paginationPosts: "posts",
  paginationOn: "on",
  paginationPage: "Page",
  paginationOf: "of",
  paginationPrevious: "Previous",
  paginationNext: "Next",
  paginationMorePages: "More pages",
  ariaViewPostsFor: "View blog posts for {{destination}}",
  ariaViewPostsTagged: "View blog posts tagged with {{tag}}",
};

const baseProps = {
  locale: "en",
  posts: [],
  baseUrl: "https://example.com",
  routeTag: "indian-passport",
  translations,
};

describe("BlogCatalogView tag label", () => {
  it("uses the resolved tag name in the heading and subtitle", () => {
    render(<BlogCatalogView {...baseProps} tagLabel="Indian Passport" />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Indian Passport Travel Posts",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("Posts about Indian Passport")).toBeInTheDocument();
  });

  it("uses the resolved tag name in the visible breadcrumb", () => {
    render(<BlogCatalogView {...baseProps} tagLabel="Indian Passport" />);

    expect(screen.getByText("Indian Passport")).toBeInTheDocument();
    expect(screen.queryByText("indian-passport")).not.toBeInTheDocument();
  });

  it("falls back to the readable slug when no tag name is stored", () => {
    render(<BlogCatalogView {...baseProps} />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "indian-passport Travel Posts",
      })
    ).toBeInTheDocument();
  });

  it("does not borrow the route tag name for a ?tag= override", () => {
    render(
      <BlogCatalogView
        {...baseProps}
        tagLabel="Indian Passport"
        tagParam="other-tag"
      />
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "other-tag Travel Posts" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Indian Passport")).not.toBeInTheDocument();
  });
});
