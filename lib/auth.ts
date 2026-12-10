import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isValidSession, SESSION_COOKIE } from "./session";

/** For server components: send to the login page unless signed in. */
export async function requireTeam() {
  if (!isValidSession((await cookies()).get(SESSION_COOKIE)?.value)) redirect("/dashboard/login");
}
