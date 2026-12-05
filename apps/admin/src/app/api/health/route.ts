import { NextResponse } from "next/server";

/** Preview/ops probe — no secrets values, only presence flags. */
export function GET() {
  return NextResponse.json({
    status: "ok",
    env: {
      clerkSecret: Boolean(process.env.CLERK_SECRET_KEY),
      clerkPublishable: Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
      databaseUrl: Boolean(process.env.DATABASE_URL),
      machineAllowlist: Boolean(process.env.MCP_ALLOWED_MACHINE_IDS),
    },
  });
}
