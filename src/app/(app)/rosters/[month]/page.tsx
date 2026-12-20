import { RosterScreen } from '@/components/roster/roster-screen';

export default async function RosterPage({
  params,
  searchParams,
}: {
  params: Promise<{ month: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { month } = await params;
  const query = await searchParams;
  const rawView = typeof query.view === 'string' ? query.view : 'company';
  const view = ['company', 'pod', 'brand', 'process', 'employee'].includes(rawView)
    ? (rawView as 'company' | 'pod' | 'brand' | 'process' | 'employee')
    : 'company';
  return <RosterScreen month={month} initialView={view} />;
}
