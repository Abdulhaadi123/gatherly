/** The API for a local load test, in a process of its own: the crowd must not share its CPU core. */
import '../dev-env.js';
import { DevStorage } from '../dev-storage.js';
import { startLocalApi } from '../local-api.js';

const port = Number(process.env.PORT);
await startLocalApi(port, {
  storage: new DevStorage(`http://127.0.0.1:${port}`),
  mailer: { send: async () => undefined },
});
// Goes when the test does, also when that was stopped half way.
process.on('disconnect', () => process.exit(0));
process.send?.('ready');
