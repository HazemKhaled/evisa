import { NextResponse } from "next/server";

/** Liveness probe — does not advertise which secrets are configured. */
export function GET() {
  return NextResponse.json({ status: "ok" });
}
