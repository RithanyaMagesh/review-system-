import "../dashboard.css";
import { PasswordField } from "./password-field";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const name = process.env.RESTAURANT_NAME ?? "Our restaurant";
  return (
    <div className="l-page">
      <section className="l-panel pattern gold">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={112} height={112} />
        <p className="l-bn">{name}</p>
        <p>Guest reviews. See how many guests scanned the table QR and sent their review to Google.</p>
      </section>
      <main className="l-side pattern">
        <form className="l-form" method="post" action="/api/dashboard/login">
          <h1>Sign in</h1>
          <p className="l-lede">For the {name} team. Use the password the owner shared with you.</p>
          <label htmlFor="password">Team password</label>
          <PasswordField />
          <label className="l-keep">
            <input type="checkbox" name="keep" defaultChecked /> Keep me signed in on this device
          </label>
          {error && <p className="l-error" role="alert">That password didn&apos;t work. Try again.</p>}
          <button className="l-go" type="submit">Sign in</button>
          <p className="l-help">Forgot the password? Ask the owner for it.</p>
        </form>
      </main>
    </div>
  );
}
