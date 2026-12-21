import { type NextRequest, NextResponse } from "next/server";

export function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;

  const card = {
    $schema:
      "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
    version: "1.0.0",
    protocolVersion: "2025-06-18",
    serverInfo: {
      name: "GetTravelVisa Agent Tools",
      version: "1.0.0",
      description:
        "Exposes visa catalog tools to retrieve visa requirements, eligibility statuses, and passport mobility data.",
    },
    transport: {
      type: "streamable-http",
      endpoint: `${origin}/api/mcp`,
    },
    capabilities: {
      tools: true,
      resources: false,
      prompts: false,
    },
    tools: [
      {
        name: "check_visa_eligibility",
        description:
          "Check visa requirements and eligibility between a passport country and destination country.",
        inputSchema: {
          type: "object",
          properties: {
            passportCountry: {
              type: "string",
              pattern: "^[a-zA-Z]{2}$",
              description:
                "The ISO 2-letter country code of the passport holder's country",
            },
            destinationCountry: {
              type: "string",
              pattern: "^[a-zA-Z]{2}$",
              description:
                "The ISO 2-letter country code of the destination country",
            },
            locale: {
              type: "string",
              description:
                "The language locale for localized content (optional, e.g. en, es, ar)",
            },
          },
          required: ["passportCountry", "destinationCountry"],
        },
      },
      {
        name: "search_destinations",
        description:
          "Search the visa catalog for available destination countries.",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The country name or query string to search for",
            },
            locale: {
              type: "string",
              description:
                "The language locale for localized content (optional, e.g. en, es, ar)",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "get_visa_free_destinations",
        description:
          "Get the visa-free, on-arrival, and eTA destinations for a passport, with maxStayDays, lastUpdated, and canonical GetTravelVisa.com URLs.",
        inputSchema: {
          type: "object",
          properties: {
            passportCountry: {
              type: "string",
              pattern: "^[a-zA-Z]{2}$",
              description:
                "The ISO 2-letter country code of the passport holder's country",
            },
            locale: {
              type: "string",
              description:
                "The language locale for localized content (optional, e.g. en, es, ar)",
            },
          },
          required: ["passportCountry"],
        },
      },
      {
        name: "get_passport_mobility_score",
        description:
          "Get the passport mobility score (visa-free + on-arrival + eTA destinations), counts by eligibility status, lastUpdated, and the canonical passport hub URL.",
        inputSchema: {
          type: "object",
          properties: {
            passportCountry: {
              type: "string",
              pattern: "^[a-zA-Z]{2}$",
              description:
                "The ISO 2-letter country code of the passport holder's country",
            },
            locale: {
              type: "string",
              description:
                "The language locale for localized content (optional, e.g. en, es, ar)",
            },
          },
          required: ["passportCountry"],
        },
      },
    ],
  };

  return new NextResponse(JSON.stringify(card, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
