import { notFound } from 'next/navigation';
import { ConflictsScreen } from '@/components/roster/conflicts-screen';
import { isValidMonth } from '@/lib/date';

export default async function ConflictsPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  if (!isValidMonth(month)) notFound();
  return <ConflictsScreen month={month} />;
}
