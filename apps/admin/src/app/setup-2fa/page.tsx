import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TwoFactorSetup } from '@/components/session-forms';
import { authedApi } from '@/lib/api';

export const metadata: Metadata = { title: 'Two-factor setup' };

/** Reaching this page without a session sends the person to /login (authedApi does the redirect). */
async function Guard() {
  await authedApi();
  return <TwoFactorSetup />;
}

export default function SetupTwoFactorPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Suspense>
        <Guard />
      </Suspense>
    </main>
  );
}
