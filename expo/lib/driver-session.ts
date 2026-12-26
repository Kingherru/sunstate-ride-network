// The one place the screens read the driver's sign-in from. Secure sign-in with the existing driver
// accounts is connected here once the app's account client is in place; until then nobody can sign in,
// and no screen shows any data.
export const signInReady = false;

export function useSession(): { session: { user: { email?: string } } | null; loading: boolean } {
  return { session: null, loading: false };
}

export async function signIn(_email: string, _password: string): Promise<void> {
  throw new Error("Sign-in is not connected yet.");
}

export async function signOut(): Promise<void> {}
