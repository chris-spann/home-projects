import Link from "next/link";

export default function IssueNotFound() {
  return (
    <div className="py-16 text-center">
      <p className="eyebrow mb-2">404</p>
      <h1 className="mb-2 text-xl font-semibold">Issue not found</h1>
      <p className="text-sm text-[var(--muted)]">
        It may have been deleted.{" "}
        <Link href="/" className="text-[var(--accent)] underline">
          Back to issues
        </Link>
      </p>
    </div>
  );
}
