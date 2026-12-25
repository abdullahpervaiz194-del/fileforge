import { readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type { AuthProvider, Role } from "./auth";

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  provider?: AuthProvider;
  googleSub?: string;
  avatar?: string;
  createdAt: string;
}

const PRIMARY_DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const FALLBACK_DATA_DIR = path.join(tmpdir(), "fileforge-data");

let activeDir = PRIMARY_DATA_DIR;

function usersFilePath(dir = activeDir) {
  return path.join(dir, "users.json");
}

export async function loadUsers(): Promise<StoredUser[]> {
  for (const dir of [activeDir, FALLBACK_DATA_DIR]) {
    try {
      const raw = await readFile(usersFilePath(dir), "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as StoredUser[];
    } catch {
      // try next location
    }
  }
  return [];
}

async function saveUsers(users: StoredUser[]): Promise<void> {
  const payload = JSON.stringify(users, null, 2);
  try {
    await mkdir(activeDir, { recursive: true });
    await writeFile(usersFilePath(activeDir), payload, "utf8");
  } catch {
    // Serverless read-only filesystem fallback (e.g. Vercel /var/task)
    activeDir = FALLBACK_DATA_DIR;
    try {
      await mkdir(activeDir, { recursive: true });
      await writeFile(usersFilePath(activeDir), payload, "utf8");
    } catch {
      // Non-fatal: JWT session still works statelessly
    }
  }
}

export async function findUserByEmail(email: string): Promise<StoredUser | undefined> {
  const users = await loadUsers();
  return users.find((u) => u.email.toLowerCase() === email.toLowerCase());
}

export async function createUser(u: Omit<StoredUser, "createdAt">): Promise<StoredUser> {
  const users = await loadUsers();
  const user: StoredUser = { ...u, createdAt: new Date().toISOString() };
  users.push(user);
  await saveUsers(users);
  return user;
}

export async function upsertGoogleUser(profile: {
  email: string;
  name: string;
  googleSub: string;
  avatar?: string;
}): Promise<StoredUser> {
  const users = await loadUsers();
  const idx = users.findIndex((u) => u.email.toLowerCase() === profile.email.toLowerCase());
  if (idx >= 0) {
    const existing = users[idx];
    const updated: StoredUser = {
      ...existing,
      name: profile.name || existing.name,
      googleSub: profile.googleSub,
      avatar: profile.avatar || existing.avatar,
      provider: existing.provider ?? "google",
    };
    users[idx] = updated;
    await saveUsers(users);
    return updated;
  }
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const isAdmin = Boolean(adminEmail && profile.email.toLowerCase() === adminEmail);
  const created: StoredUser = {
    id: crypto.randomUUID(),
    email: profile.email,
    name: profile.name || profile.email.split("@")[0],
    passwordHash: "",
    role: isAdmin ? "admin" : "user",
    provider: "google",
    googleSub: profile.googleSub,
    avatar: profile.avatar,
    createdAt: new Date().toISOString(),
  };
  users.push(created);
  await saveUsers(users);
  return created;
}

export async function ensureBootstrapAdmin(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!adminEmail || !adminPassword) return;
  const users = await loadUsers();
  if (!users.some((u) => u.role === "admin")) {
    const { hashPassword } = await import("./auth");
    await createUser({
      id: crypto.randomUUID(),
      email: adminEmail,
      name: "Administrator",
      passwordHash: await hashPassword(adminPassword),
      role: "admin",
      provider: "credentials",
    });
  }
}

export function publicUser(u: StoredUser) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    provider: u.provider ?? "credentials",
    avatar: u.avatar,
    createdAt: u.createdAt,
  };
}
