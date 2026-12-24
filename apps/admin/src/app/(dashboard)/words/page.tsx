import type { Metadata } from 'next';
import { LongField } from '@/components/fields';
import { ActionForm } from '@/components/forms';
import { Card, PageTitle } from '@/components/ui';
import { blockedWordsAction } from '@/lib/actions/content';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Blocked words' };

export default async function WordsPage() {
  const [{ words }, admin] = await Promise.all([
    call((api) => api.GET('/v1/admin/blocked-words')),
    call((api) => api.GET('/v1/admin/auth/me')),
  ]);
  const canChange = admin.role === 'SUPER_ADMIN' || admin.role === 'ADMIN';
  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Blocked words" />
      <Card>
        <div className="mb-4 flex flex-col gap-2 text-sm text-muted">
          <p>
            Nobody can write these in a post, comment, chat, profile, event, plan or listing. The
            app asks them to change the text. Keep the list for the worst: everything else is for
            reports.
          </p>
          <p>
            One entry per line. A star at the end covers every ending (
            <code className="font-mono">word*</code> also stops{' '}
            <code className="font-mono">words</code>). Capitals, accents, stretched letters and
            digits used as letters are seen through. Changes apply within a minute.
          </p>
        </div>
        {canChange ? (
          <ActionForm action={blockedWordsAction} label="Save the list" keep>
            <LongField
              label={`${words.length} entries`}
              name="words"
              defaultValue={words.join('\n')}
              rows={18}
              dir="auto"
              spellCheck={false}
            />
          </ActionForm>
        ) : (
          <pre className="whitespace-pre-wrap text-sm" dir="auto">
            {words.join('\n')}
          </pre>
        )}
      </Card>
    </div>
  );
}
