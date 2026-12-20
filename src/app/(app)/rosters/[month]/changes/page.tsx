export default async function ChangesPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  return (
    <main className="p-6">
      <h1 className="text-text text-2xl font-semibold">Changes — {month}</h1>
      <p className="text-muted mt-2 text-sm">Change lab arrives in Phase 6.</p>
    </main>
  );
}
