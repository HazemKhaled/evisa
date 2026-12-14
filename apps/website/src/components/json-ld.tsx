interface JsonLdProps {
  data: Record<string, unknown>;
  id?: string;
}

/**
 * Serializes structured data for an inline script element.
 *
 * `<` becomes its `\u003c` escape so database-sourced text cannot close the
 * script element early and inject markup. JSON decoding is unaffected.
 */
function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * JSON-LD structured data component
 * Renders JSON-LD script tags for SEO
 * Uses plain <script> tag instead of next/script for proper SSR
 */
export function JsonLd({ data, id = "json-ld" }: JsonLdProps) {
  return (
    <script
      id={id}
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd(data),
      }}
    />
  );
}

interface MultipleJsonLdProps {
  data: Record<string, unknown>[];
}

/**
 * Multiple JSON-LD structured data component
 * Renders multiple JSON-LD script tags within a @graph structure for SEO
 */
export function MultipleJsonLd({ data }: MultipleJsonLdProps) {
  const graph = {
    "@context": "https://schema.org",
    "@graph": data.map(item => {
      // Remove @context from individual items if present to avoid redundancy in @graph
      const { "@context": _, ...rest } = item;
      return rest;
    }),
  };

  return (
    <script
      id="json-ld-graph"
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd(graph),
      }}
    />
  );
}
