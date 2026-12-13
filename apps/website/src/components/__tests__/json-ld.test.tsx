import { render } from "@testing-library/react";

import { JsonLd, MultipleJsonLd } from "../json-ld";

/**
 * Tests for JSON-LD components
 * These tests verify that JSON-LD structured data is rendered correctly
 * as plain <script type="application/ld+json"> tags in SSR HTML
 */

describe("JsonLd component", () => {
  it("should render JSON-LD script with correct data", () => {
    const testData = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Test Organization",
      url: "https://test.com",
    };

    render(<JsonLd data={testData} />);

    const script = document.querySelector('script[id="json-ld"]');
    expect(script).toBeInTheDocument();
    expect(script).toHaveAttribute("type", "application/ld+json");
    expect(script).toHaveTextContent(JSON.stringify(testData));
  });

  it("should handle complex nested data", () => {
    const complexData = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: "Test Article",
      author: {
        name: "Test Author",
        type: "Person",
      },
      publisher: {
        name: "Test Publisher",
        logo: {
          url: "https://test.com/logo.png",
          width: 200,
          height: 60,
        },
      },
    };

    render(<JsonLd data={complexData} />);

    const script = document.querySelector('script[id="json-ld"]');
    expect(script).toHaveTextContent(JSON.stringify(complexData));
  });

  it("should handle empty data", () => {
    const emptyData = {};

    render(<JsonLd data={emptyData} />);

    const script = document.querySelector('script[id="json-ld"]');
    expect(script).toHaveTextContent("{}");
  });

  it("should keep record text inside the script element", () => {
    const injectedText = "</script><script>alert(1)</script>";
    render(
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "What are the requirements?",
              acceptedAnswer: { "@type": "Answer", text: injectedText },
            },
          ],
        }}
      />
    );

    const scripts = document.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].textContent).not.toContain("<");

    const parsed = JSON.parse(scripts[0].textContent || "");
    expect(parsed.mainEntity[0].acceptedAnswer.text).toBe(injectedText);
  });
});

describe("MultipleJsonLd component", () => {
  it("should render multiple JSON-LD objects in a single @graph script", () => {
    const testData = [
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "Test Organization",
      },
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Test Website",
      },
    ];

    render(<MultipleJsonLd data={testData} />);

    const script = document.querySelector('script[id="json-ld-graph"]');
    expect(script).toBeInTheDocument();

    const parsed = JSON.parse(script?.textContent || "");
    expect(parsed["@context"]).toBe("https://schema.org");
    expect(parsed["@graph"]).toHaveLength(2);
    expect(parsed["@graph"][0]).toEqual({
      "@type": "Organization",
      name: "Test Organization",
    });
    expect(parsed["@graph"][1]).toEqual({
      "@type": "WebSite",
      name: "Test Website",
    });
  });

  it("should handle empty array", () => {
    render(<MultipleJsonLd data={[]} />);

    const script = document.querySelector('script[id="json-ld-graph"]');
    expect(script).toBeInTheDocument();

    const parsed = JSON.parse(script?.textContent || "");
    expect(parsed["@graph"]).toEqual([]);
  });

  it("should handle single item array", () => {
    const singleData = [
      {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: "Single Article",
      },
    ];

    render(<MultipleJsonLd data={singleData} />);

    const script = document.querySelector('script[id="json-ld-graph"]');
    expect(script).toBeInTheDocument();

    const parsed = JSON.parse(script?.textContent || "");
    expect(parsed["@graph"]).toHaveLength(1);
    expect(parsed["@graph"][0]).toEqual({
      "@type": "Article",
      headline: "Single Article",
    });
  });

  it("should keep record text inside the graph script element", () => {
    const injectedText = "</script><script>alert(1)</script>";
    render(
      <MultipleJsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "What are the requirements?",
                acceptedAnswer: { "@type": "Answer", text: injectedText },
              },
            ],
          },
        ]}
      />
    );

    const scripts = document.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].textContent).not.toContain("<");

    const parsed = JSON.parse(scripts[0].textContent || "");
    expect(parsed["@graph"][0].mainEntity[0].acceptedAnswer.text).toBe(
      injectedText
    );
  });
});
