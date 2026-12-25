import { seeOther } from "@/lib/request";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST() {
  const res = seeOther("/dashboard/login");
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
