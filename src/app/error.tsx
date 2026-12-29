"use client";

import Button from "@/components/ui/Button";

/** Shown when a page fails to load, most often because Postgres isn't running. */
export default function ErrorPage() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 p-6">
      <div className="w-full max-w-md rounded-2xl bg-surface p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-thyme-900">Thyme couldn&apos;t load this page</h1>
        <p className="mb-5 mt-2 text-sm text-zinc-600">
          If you just started your computer, its database may be off. Open Docker, run{" "}
          <code className="rounded bg-zinc-100 px-1">docker compose up -d</code> in the project
          folder, then try again.
        </p>
        <Button variant="primary" size="md" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    </div>
  );
}
