import { notFound } from 'next/navigation';
import { RosterScreen } from '@/components/roster/roster-screen';
import { isValidMonth } from '@/lib/date';

export default async function RosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ month: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { month } = await params;
  if (!isValidMonth(month)) notFound();
  const query = await searchParams;
  const rawView = typeof query.view === 'string' ? query.view : 'company';
  const view = ['company', 'pod', 'brand', 'process', 'employee'].includes(rawView)
    ? (rawView as 'company' | 'pod' | 'brand' | 'process' | 'employee')
    : 'company';
  const initialProcessId = typeof query.processId === 'string' ? query.processId : undefined;
  const initialDate =
    typeof query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
      ? query.date
      : undefined;
  return (
    <RosterScreen
      key={`${month}:${view}:${initialProcessId ?? ''}:${initialDate ?? ''}`}
      month={month}
      initialView={view}
      initialProcessId={initialProcessId}
      initialDate={initialDate}
    />
  );
}
