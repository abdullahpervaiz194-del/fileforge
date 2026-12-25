import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { loadUsers, publicUser } from "@/lib/users";

export default async function AdminPage() {
  const user = await getSession();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/");
  const users = (await loadUsers()).map(publicUser);

  return (
    <div className="space-y-5">
      <div>
        <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          ADMIN CONSOLE
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Registered Accounts
        </h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          {users.length} registered {users.length === 1 ? "account" : "accounts"}
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-[#27272a] dark:bg-[#18181b]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-[#27272a]">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-[#121216]">
                <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{u.name}</td>
                <td className="px-4 py-3 text-slate-600 dark:text-zinc-300">{u.email}</td>
                <td className="px-4 py-3">
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400">
                    {u.provider === "google" ? "Google" : "Email"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={
                      u.role === "admin"
                        ? "rounded-full bg-indigo-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400"
                        : "font-mono text-xs text-slate-500 dark:text-zinc-400"
                    }
                  >
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-zinc-500">
                  {new Date(u.createdAt).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
