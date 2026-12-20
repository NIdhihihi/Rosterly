import { ChangesScreen } from '@/components/roster/changes-screen';

export default async function ChangesPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  return <ChangesScreen month={month} />;
}
