import "../dashboard.css";
import { PasswordField } from "./password-field";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const name = process.env.RESTAURANT_NAME || "Our restaurant";
  return (
    <div className="si-page">
      <section className="si-panel pattern gold">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={112} height={112} />
        <p className="si-bn">{name}</p>
        <p>Guest reviews. See how many guests scanned the table QR and sent their review to Google.</p>
      </section>
      <main className="si-side pattern">
        <form className="si-form" method="post" action="/api/dashboard/login">
          <h1>Sign in</h1>
          <p className="si-lede">For the {name} team. Use the password the owner shared with you.</p>
          <label htmlFor="password">Team password</label>
          <PasswordField />
          <label className="si-keep">
            <input type="checkbox" name="keep" defaultChecked /> Keep me signed in on this device
          </label>
          {error === "setup" && (
            <p className="si-error" role="alert">
              Sign-in isn&apos;t set up yet. Add DASHBOARD_PASSWORD and SESSION_SECRET to .env.local (or Vercel), then restart the app.
            </p>
          )}
          {error === "wait" && <p className="si-error" role="alert">Too many wrong passwords. Wait 15 minutes, then try again.</p>}
          {error && error !== "setup" && error !== "wait" && <p className="si-error" role="alert">That password didn&apos;t work. Try again.</p>}
          <button className="si-go" type="submit">Sign in</button>
          <p className="si-help">Forgot the password? Ask the owner for it.</p>
        </form>
      </main>
    </div>
  );
}
