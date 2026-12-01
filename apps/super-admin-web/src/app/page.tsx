import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";
import { ConnectionStatus } from "@/components/operations/connection-status";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">3:11 Security</p>
          <h1 className="text-xl font-semibold">Super Admin</h1>
        </div>
        <Show when="signed-in">
          <div className="flex items-center gap-3">
            <ConnectionStatus />
            <UserButton />
          </div>
        </Show>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <section className="w-full max-w-3xl">
          <p className="mb-4 text-sm font-semibold uppercase tracking-wider text-blue-600">
            Platform Control
          </p>
          <h2 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Manage regions, administrators, and platform-level safety data.
          </h2>
          <p className="mt-6 max-w-2xl text-base leading-7 text-slate-600">
            Sign in with your super-admin account to manage regions, assign
            regional admins and oversee SOS alerts across Namibia.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Show when="signed-out">
              <SignInButton>
                <button className="h-11 rounded-md bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700">
                  Sign in
                </button>
              </SignInButton>
              <SignUpButton>
                <button className="h-11 rounded-md border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                  Create account
                </button>
              </SignUpButton>
            </Show>
            <Show when="signed-in">
              <a
                className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700"
                href="/dashboard"
              >
                Open dashboard
              </a>
            </Show>
          </div>
        </section>
      </main>
    </div>
  );
}
