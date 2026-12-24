import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/components/session-forms';

export const metadata: Metadata = { title: 'Sign in' };

async function Form({ searchParams }: { searchParams: PageProps<'/login'>['searchParams'] }) {
  const { expired } = await searchParams;
  return <LoginForm expired={expired === '1'} />;
}

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
