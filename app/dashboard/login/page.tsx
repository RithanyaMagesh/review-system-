import "../dashboard.css";
import { PasswordField } from "./password-field";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const name = process.env.RESTAURANT_NAME ?? "Our restaurant";
  return (
    <div className="l-page pattern gold">
      <main className="l-wrap">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="l-logo" src="/logo.png" alt={name} width={104} height={104} />
        <form className="l-form" method="post" action="/api/dashboard/login">
          <p className="l-bn">{name}</p>
          <p className="l-bs">Guest reviews dashboard</p>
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
        <p className="l-foot">Only for restaurant staff</p>
      </main>
    </div>
  );
}
