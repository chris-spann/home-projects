import Link from "next/link";
import HomeMark from "@/components/HomeMark";

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <div className="mb-3 flex justify-center">
        <HomeMark size={48} />
      </div>
      <h1 className="mb-2 text-2xl font-semibold">Page not found</h1>
      <p className="mx-auto mb-6 max-w-md text-[var(--muted)]">
        This project — or page — doesn&apos;t exist. It may have been deleted, or the link is off.
      </p>
      <Link
        href="/"
        className="inline-block rounded-lg bg-[var(--accent)] px-4 py-2 text-white hover:opacity-90"
      >
        Back to your projects
      </Link>
    </div>
  );
}
