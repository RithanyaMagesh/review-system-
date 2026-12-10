import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, SESSION_COOKIE, type Role } from "./session";

export async function currentRole(): Promise<Role | null> {
  return readSession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For server components: redirect to login unless the session has the role. */
export async function requireRole(min: Role = "staff"): Promise<Role> {
  const role = await currentRole();
  if (!role || (min === "manager" && role !== "manager")) redirect("/dashboard/login");
  return role;
}
