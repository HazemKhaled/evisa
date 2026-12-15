export type ConsentDecision = "granted" | "rejected";

export interface ConsentRecord {
  decision: ConsentDecision;
  /** Unix ms when the visitor made the decision. */
  timestamp: number;
  /** CMP / vendor version that produced the record. */
  cmpVersion: string;
}
