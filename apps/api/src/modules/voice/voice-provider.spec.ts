import { ConfigService } from '@nestjs/config';
import { jwtVerify } from 'jose';
import { VoiceProvider } from './voice-provider.js';

const SECRET = 'a-secret-that-only-this-test-knows-0123';
const provider = (env: Record<string, string>) =>
  new VoiceProvider({ get: (key: string) => env[key] } as unknown as ConfigService<never, true>);
const livekit = () =>
  provider({
    VOICE_PROVIDER: 'livekit',
    LIVEKIT_URL: 'wss://voice.example.com',
    LIVEKIT_API_KEY: 'key-1',
    LIVEKIT_API_SECRET: SECRET,
  });

describe('VoiceProvider', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gives a pass for one room and one person', async () => {
    const pass = await livekit().pass('circle-1', 'user-1', 'Sara');
    const { payload } = await jwtVerify(pass!.token, new TextEncoder().encode(SECRET));
    expect(pass).toMatchObject({ provider: 'livekit', url: 'wss://voice.example.com' });
    expect(payload).toMatchObject({
      iss: 'key-1',
      sub: 'user-1',
      name: 'Sara',
      video: { roomJoin: true, room: 'circle-1', canPublish: true },
    });
    expect(payload.exp! - payload.nbf!).toBe(600);
  });

  it('has no pass without a provider, and none is needed for the demo', async () => {
    const closed = provider({ VOICE_PROVIDER: 'none' });
    expect(closed.available).toBe(false);
    await expect(closed.pass('r', 'u', 'n')).rejects.toMatchObject({ status: 503 });
    await expect(provider({ VOICE_PROVIDER: 'demo' }).pass('r', 'u', 'n')).resolves.toBeNull();
  });

  it('tells the media server to take someone out, and survives when it is away', async () => {
    const call = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', call);
    await livekit().remove('circle-1', 'user-1');
    const [url, request] = call.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://voice.example.com/twirp/livekit.RoomService/RemoveParticipant');
    expect(JSON.parse(request.body as string)).toEqual({ room: 'circle-1', identity: 'user-1' });
    call.mockRejectedValue(new Error('offline'));
    await expect(livekit().allowMicrophone('circle-1', 'user-1', false)).resolves.toBeUndefined();
  });
});
