import { NextResponse } from "next/server";
export async function GET() {
  return NextResponse.json({ app: "KFC North", status: "online", leagueId: "91558362", timestamp: new Date().toISOString() });
}
