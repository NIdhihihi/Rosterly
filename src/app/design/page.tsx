import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DesignGallery } from '@/components/design-gallery';

export const metadata: Metadata = {
  title: 'Design system — Rosterly',
};

/** Dev-only component gallery (DESIGN.md section 3). It returns 404 in production. */
export default function DesignPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <DesignGallery />;
}
