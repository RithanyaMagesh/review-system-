export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="wrap narrow">
      <h1>Team dashboard</h1>
      <p className="muted">Sign in with the staff or manager password.</p>
      <form method="post" action="/api/dashboard/login" className="card">
        <label className="topic-label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
        {error && <p className="error">That password didn't work.</p>}
        <button className="btn-primary" type="submit">Sign in</button>
      </form>
    </main>
  );
}
