export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
}

export function useFixtures(): boolean {
  return process.env.GOOGLE_USE_FIXTURES === "true";
}
