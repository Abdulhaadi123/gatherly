import type { Metadata } from 'next';
import Link from 'next/link';
import { Field } from '@/components/fields';
import { ActionForm, ChoiceForm, ReasonForm } from '@/components/forms';
import { Badge, Card, Heading, PageTitle, dateTime } from '@/components/ui';
import { eraseUserAction, unverifyAction, userAction } from '@/lib/actions/people';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Person' };

const MUTE_LENGTHS = [
  { value: 24, label: '1 day' },
  { value: 72, label: '3 days' },
  { value: 168, label: '7 days' },
  { value: 720, label: '30 days' },
];
const TIERS = [1, 2, 3].map((value) => ({ value, label: `Tier ${value}` }));
const BADGES = {
  MODERATOR: 'Moderator',
  FOUNDING_MEMBER: 'Founding member',
  SOCIAL_STARTER: 'Social Starter',
} as const;

export default async function UserDetailPage({ params }: PageProps<'/users/[id]'>) {
  const { id } = await params;
  const [me, admin] = await Promise.all([
    call((api) => api.GET('/v1/admin/users/{id}', { params: { path: { id } } })),
    call((api) => api.GET('/v1/admin/auth/me')),
  ]);

  const canModerate = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'].includes(admin.role);
  const canBan = ['SUPER_ADMIN', 'ADMIN'].includes(admin.role);
  const pending = me.status === 'PENDING_APPROVAL';
  const isModerator = me.badges.includes('MODERATOR');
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
            <Heading>Photos</Heading>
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
            <Heading>Profile</Heading>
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
                ['Warnings', String(me.warnings)],
                ['Muted until', me.mutedUntil ? dateTime(me.mutedUntil) : '–'],
                ['Tier', String(me.tier)],
                [
                  'Trust score',
                  me.trustCount > 0 ? `${me.trustScore.toFixed(1)} (${me.trustCount})` : 'New',
                ],
                ['Photo verified', me.isPhotoVerified ? 'Yes' : 'No'],
                ['Badges', me.badges.map((kind) => BADGES[kind]).join(', ') || '–'],
                [
                  'Invited by',
                  me.invitedBy ? (
                    <Link href={`/users/${me.invitedBy.id}`} className="hover:underline">
                      {me.invitedBy.displayName}
                    </Link>
                  ) : (
                    '–'
                  ),
                ],
              ].map(([k, v]) => (
                <div key={String(k)}>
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
            <Card className="flex flex-col gap-4">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Conduct</h2>
              <ReasonForm
                action={userAction.bind(null, id, 'warn')}
                label="Send a warning"
                placeholder="What they did (they will read this)"
              />
              <hr className="border-border" />
              {me.mutedUntil ? (
                <ReasonForm
                  action={userAction.bind(null, id, 'unmute')}
                  label="Lift the mute"
                  needsReason={false}
                />
              ) : (
                <ChoiceForm
                  action={userAction.bind(null, id, 'mute')}
                  label="Mute"
                  name="hours"
                  choiceLabel="How long"
                  choices={MUTE_LENGTHS}
                  reason="Why (they will read this)"
                />
              )}
              {me.isPhotoVerified ? (
                <>
                  <hr className="border-border" />
                  <ReasonForm
                    action={unverifyAction.bind(null, id)}
                    label="Take the verified tick away"
                    placeholder="Why (they will read this)"
                    danger
                  />
                </>
              ) : null}
              {canBan ? (
                <>
                  <hr className="border-border" />
                  <ChoiceForm
                    action={userAction.bind(null, id, 'tier')}
                    label="Set tier"
                    name="tier"
                    choiceLabel="Tier"
                    choices={TIERS}
                    initial={me.tier}
                  />
                  <hr className="border-border" />
                  <ActionForm
                    action={userAction.bind(null, id, 'moderator-badge')}
                    label={
                      isModerator ? 'Take the Moderator badge back' : 'Give the Moderator badge'
                    }
                  >
                    <input type="hidden" name="on" value={isModerator ? 'no' : 'yes'} />
                    <p className="text-sm text-muted">
                      Everybody sees it on their profile. It gives no access to this panel.
                    </p>
                  </ActionForm>
                </>
              ) : null}
            </Card>
            {removed && canBan ? (
              <Card>
                <Heading>Restore</Heading>
                <ReasonForm
                  action={userAction.bind(null, id, 'restore')}
                  label="Restore account"
                  needsReason={false}
                  placeholder="Note (optional)"
                />
              </Card>
            ) : null}
            {admin.role === 'SUPER_ADMIN' && me.status !== 'DELETED' ? (
              <Card className="flex flex-col gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                  Delete account
                </h2>
                <p className="text-sm text-muted">
                  For somebody who asked by mail because they cannot open the app. Check first that
                  they wrote from the address of this account.
                </p>
                <ActionForm
                  action={eraseUserAction.bind(null, id)}
                  label="Delete for good"
                  confirm="Delete this account? Their profile, photos and posts are gone at once, and nobody can bring them back."
                  danger
                >
                  <Field label="Address they wrote from" name="email" type="email" required />
                  <Field label="Reason" name="reason" required minLength={3} maxLength={500} />
                </ActionForm>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
