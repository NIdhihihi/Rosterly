import { notFound } from 'next/navigation';
import { ChangesScreen } from '@/components/roster/changes-screen';
import { isValidMonth } from '@/lib/date';

export default async function ChangesPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  if (!isValidMonth(month)) notFound();
  return <ChangesScreen month={month} />;
}
