import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { loadUsers as loadAllUsers, publicUser } from "@/lib/users";

export async function GET() {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Forbidden — admin role required" }, { status: 403 });
  const users = (await loadAllUsers()).map(publicUser);
  return NextResponse.json({ users, total: users.length });
}
