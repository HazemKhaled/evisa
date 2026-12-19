import { render, screen } from "@testing-library/react";
import React from "react";

import { BlogCardMeta } from "../blog-card-components";

const post = {
  id: 7,
  slug: "post-one",
  title: "Title",
  description: "Description",
  content: "",
  author: "GetTravelVisa Content Team",
  publishedAt: "2026-12-17T19:02:55.000Z",
  image: "",
  destinations: [],
  tags: [],
};

describe("BlogCardMeta wrapping", () => {
  it("keeps the date on one line so it never breaks before the year", () => {
    render(<BlogCardMeta post={post} locale="ar" />);

    const time = screen.getByText(/\d{4}/).closest("time");

    expect(time).not.toBeNull();
    expect(time?.className).toContain("whitespace-nowrap");
  });

  it("wraps the row between author and date instead of inside either", () => {
    render(<BlogCardMeta post={post} locale="ar" />);

    const row = screen.getByText(post.author).parentElement;

    expect(row?.className).toContain("flex-wrap");
    expect(row?.className).toContain("gap-x-4");
    expect(row?.className).not.toContain("space-x-4");
  });
});
