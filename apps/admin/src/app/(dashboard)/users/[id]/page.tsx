import type { Metadata } from 'next';
import Link from 'next/link';
import { ReasonForm } from '@/components/forms';
import { Badge, Card, PageTitle, dateTime } from '@/components/ui';
import { userAction } from '@/lib/actions';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Person' };

export default async function UserDetailPage({ params }: PageProps<'/users/[id]'>) {
  const { id } = await params;
  const [me, admin] = await Promise.all([
    call((api) => api.GET('/v1/admin/users/{id}', { params: { path: { id } } })),
    call((api) => api.GET('/v1/admin/auth/me')),
  ]);

  const canModerate = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'].includes(admin.role);
  const canBan = ['SUPER_ADMIN', 'ADMIN'].includes(admin.role);
  const pending = me.status === 'PENDING_APPROVAL';
  const removed = me.status === 'SUSPENDED' || me.status === 'BANNED';

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <Link href="/users" className="text-sm text-muted hover:underline">
        ← People
      </Link>
      <PageTitle title={me.displayName}>
        <Badge value={me.status} />
      </PageTitle>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
              Photos
            </h2>
            {me.photos.length === 0 ? (
              <p className="text-sm text-muted">No photos yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {me.photos.map((p) => (
                  // Signed, short-lived storage links: plain <img>, no image optimiser needed.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={p.id}
                    src={p.url}
                    alt={p.isMain ? 'Main photo' : 'Photo'}
                    className="aspect-square w-full rounded-2xl object-cover"
                  />
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
              Profile
            </h2>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {[
                ['Email', `${me.email}${me.emailVerified ? ' ✓ verified' : ' (not verified)'}`],
                ['City', me.city?.name ?? '–'],
                ['Birthday', me.dateOfBirth ?? '–'],
                ['Gender', me.gender?.toLowerCase() ?? '–'],
                ['University', me.university ?? '–'],
                ['Workplace', me.workplace ?? '–'],
                ['Completion', `${me.completion.percent}%`],
                ['Language', me.language],
                ['Joined', dateTime(me.createdAt)],
                ['Last active', me.lastActiveAt ? dateTime(me.lastActiveAt) : '–'],
                ['Active sessions', String(me.activeSessions)],
                ['Open reports', String(me.openReports)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            {me.bio ? <p className="mt-4 whitespace-pre-wrap text-sm">{me.bio}</p> : null}
            {me.teach.length + me.learn.length + me.interests.length > 0 ? (
              <p className="mt-4 text-sm text-muted">
                Teach: {me.teach.map((s) => s.name).join(', ') || '–'} · Learn:{' '}
                {me.learn.map((s) => s.name).join(', ') || '–'} · Interests:{' '}
                {me.interests.map((s) => s.name).join(', ') || '–'}
              </p>
            ) : null}
            {me.prompts.map((p) => (
              <p key={p.questionId} className="mt-3 text-sm">
                <span className="text-muted">{p.question}</span>
                <br />
                <strong>{p.answer}</strong>
              </p>
            ))}
            {me.statusReason ? (
              <p className="mt-4 rounded-xl bg-surface-muted p-3 text-sm">
                Note on file: {me.statusReason}
              </p>
            ) : null}
          </Card>
        </div>

        {canModerate ? (
          <div className="flex flex-col gap-4">
            {pending ? (
              <Card className="flex flex-col gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Review</h2>
                {me.onboardingCompleted ? (
                  <ReasonForm
                    action={userAction.bind(null, id, 'approve')}
                    label="Approve profile"
                    needsReason={false}
                    placeholder="Reason"
                  />
                ) : (
                  <p className="rounded-xl bg-surface-muted p-3 text-sm">
                    They have not finished the sign-up steps yet (birthday, gender, city and a
                    photo), so the profile cannot be approved. You can still send it back with a
                    note.
                  </p>
                )}
                <hr className="border-border" />
                <ReasonForm
                  action={userAction.bind(null, id, 'request-changes')}
                  label="Send back with a note"
                  placeholder="What should they change? (they will see this)"
                />
              </Card>
            ) : null}
            {me.status === 'ACTIVE' || pending ? (
              <Card className="flex flex-col gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                  Moderation
                </h2>
                <ReasonForm
                  action={userAction.bind(null, id, 'suspend')}
                  label="Suspend"
                  placeholder="Reason (kept in the audit log)"
                  danger
                />
                {canBan ? (
                  <ReasonForm
                    action={userAction.bind(null, id, 'ban')}
                    label="Ban"
                    placeholder="Reason (kept in the audit log)"
                    danger
                  />
                ) : null}
              </Card>
            ) : null}
            {removed && canBan ? (
              <Card>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
                  Restore
                </h2>
                <ReasonForm
                  action={userAction.bind(null, id, 'restore')}
                  label="Restore account"
                  needsReason={false}
                  placeholder="Note (optional)"
                />
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
