import { Suspense } from "react";
import { connection } from "next/server";
import { auth, signIn, signOut } from "@/lib/auth";

async function AuthSection() {
  await connection(); // Next.js 16 ko batata hai ki request-time par render kare
  const session = await auth();

  if (session?.user) {
    return (
      <div className="space-y-4 border p-4 rounded">
        <p><strong>Logged in as:</strong> {session.user.name}</p>
        <p><strong>Email:</strong> {session.user.email}</p>
        <p><strong>DB User ID:</strong> {session.user.id}</p>

        <form
          action={async () => {
            "use server";
            await signOut();
          }}
        >
          <button
            type="submit"
            className="px-4 py-2 bg-red-600 text-white rounded"
          >
            Sign Out
          </button>
        </form>
      </div>
    );
  }

  return (
    <form
      action={async () => {
        "use server";
        await signIn("github");
      }}
    >
      <button
        type="submit"
        className="px-4 py-2 bg-black text-white rounded"
      >
        Sign in with GitHub
      </button>
    </form>
  );
}

export default function HomePage() {
  return (
    <main className="p-8 max-w-md mx-auto">
      <h1 className="text-2xl font-bold mb-4">RepoMind — Phase 1 Auth Test</h1>
      <Suspense fallback={<p>Loading session...</p>}>
        <AuthSection />
      </Suspense>
    </main>
  );
}
