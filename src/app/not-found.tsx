import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-text text-2xl font-semibold">Page not found</h1>
      <p className="text-muted text-sm">
        The page does not exist. Check the address, including the month.
      </p>
      <Link href="/" className="text-primary text-sm hover:underline">
        Back to dashboard
      </Link>
    </main>
  );
}
