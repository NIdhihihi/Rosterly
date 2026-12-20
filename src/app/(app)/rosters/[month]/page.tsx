export default async function RosterPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  return (
    <main className="p-6">
      <h1 className="text-text text-2xl font-semibold">Roster — {month}</h1>
      <p className="text-muted mt-2 text-sm">Roster grid arrives in Phase 6.</p>
    </main>
  );
}
