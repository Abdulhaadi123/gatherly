import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ADMIN_SECTIONS, findSection } from '@/lib/nav';

export function generateStaticParams() {
  return ADMIN_SECTIONS.map((s) => ({ section: s.slug }));
}

export async function generateMetadata({ params }: PageProps<'/[section]'>): Promise<Metadata> {
  const { section } = await params;
  return { title: findSection(section)?.label ?? 'Not found' };
}

export default async function SectionPage({ params }: PageProps<'/[section]'>) {
  const { section: slug } = await params;
  const section = findSection(slug);
  if (!section) notFound();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <p className="text-sm font-semibold text-primary">Planned for phase {section.phase}</p>
        <h1 className="text-3xl font-extrabold">{section.label}</h1>
        <p className="mt-1 text-muted">{section.summary}</p>
      </header>

      <section className="rounded-3xl border border-border bg-surface p-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
          This module will cover
        </h2>
        <ul className="list-disc space-y-1.5 ps-5 text-sm">
          {section.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
