import { NextResponse } from "next/server";
import { TOOLS } from "@/lib/tools";

export async function GET() {
  return NextResponse.json({ tools: TOOLS, count: TOOLS.length });
}
