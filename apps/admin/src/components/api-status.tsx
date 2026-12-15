import { unwrap } from '@gatherly/api-client';
import { io } from 'next/cache';
import { publicApi } from '@/lib/api';

async function loadConfig() {
  try {
    return { ok: true as const, config: unwrap(await publicApi.GET('/v1/meta/app-config')) };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/** Server component: asks the API for its launch config and shows the result. */
export async function ApiStatus() {
  // Live data: keep it out of the static shell (Cache Components, Next 16).
  await io();
  const result = await loadConfig();

  if (!result.ok) {
    return (
      <div className="text-sm">
        <p className="font-semibold text-danger">Cannot reach the API</p>
        <p className="text-muted">{result.message}</p>
      </div>
    );
  }

  const { config } = result;
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-muted">Status</dt>
        <dd className="font-semibold text-success">Connected</dd>
      </div>
      <div>
        <dt className="text-muted">Minimum app version</dt>
        <dd className="font-semibold">{config.minSupportedAppVersion}</dd>
      </div>
      <div>
        <dt className="text-muted">Languages</dt>
        <dd className="font-semibold">{config.languages.map((l) => l.code).join(', ')}</dd>
      </div>
    </dl>
  );
}
