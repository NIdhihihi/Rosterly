import { ConflictsScreen } from '@/components/roster/conflicts-screen';

export default async function ConflictsPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  return <ConflictsScreen month={month} />;
}
