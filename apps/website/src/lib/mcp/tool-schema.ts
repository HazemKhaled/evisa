/**
 * Input-schema fragments shared by the MCP tool list and the server card.
 *
 * The JSON-RPC endpoint and the server card describe the same four tools to
 * two different consumers, so the fields they have in common are defined once
 * here. The tool lists themselves stay separate: they carry different
 * surrounding metadata (protocol version, transport, origin) per document.
 */

export const localeProperty = {
  type: "string",
  description:
    "The language locale for localized content (optional, e.g. en, es, ar)",
};

export const passportCountryProperty = {
  type: "string",
  pattern: "^[a-zA-Z]{2}$",
  description: "The ISO 2-letter country code of the passport holder's country",
};

export const destinationCountryProperty = {
  type: "string",
  pattern: "^[a-zA-Z]{2}$",
  description: "The ISO 2-letter country code of the destination country",
};
