import { createHash, createHmac } from 'node:crypto';

export interface SigningIdentity {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
}

/** Where the files are: "https://bucket.s3.region.amazonaws.com", and what comes before a key. */
export interface FilePlace {
  origin: string;
  prefix: string;
  region: string;
}

const hmac = (key: string | Buffer, text: string) =>
  createHmac('sha256', key).update(text, 'utf8').digest();

/** As AWS wants it (RFC 3986): encodeURIComponent leaves these five alone. */
const encoded = (text: string) =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * Signs links to private files (AWS Signature Version 4, GET only).
 *
 * The AWS SDK does the same, but builds a whole request for every link: more than half a millisecond
 * of processor time, on a page that shows fifty pictures. This takes a hundredth of that. The test
 * holds both next to each other, letter by letter.
 */
export class LinkSigner {
  /** The key of the day: four rounds of hashing that are the same for every link of one date. */
  private daily: { of: string; key: Buffer } | null = null;

  constructor(private readonly place: FilePlace) {}

  sign(identity: SigningIdentity, file: string, expiresInSeconds: number, at: Date): string {
    const { origin, prefix, region } = this.place;
    const time = at.toISOString().replace(/[-:]|\.\d{3}/g, '');
    const date = time.slice(0, 8);
    const scope = `${date}/${region}/s3/aws4_request`;
    const path = `${prefix}/${file.split('/').map(encoded).join('/')}`;
    const before = [
      'X-Amz-Algorithm=AWS4-HMAC-SHA256',
      'X-Amz-Content-Sha256=UNSIGNED-PAYLOAD',
      `X-Amz-Credential=${encoded(`${identity.accessKeyId}/${scope}`)}`,
      `X-Amz-Date=${time}`,
      `X-Amz-Expires=${expiresInSeconds}`,
      ...(identity.sessionToken ? [`X-Amz-Security-Token=${encoded(identity.sessionToken)}`] : []),
    ].join('&');
    const after = 'X-Amz-SignedHeaders=host&x-amz-checksum-mode=ENABLED&x-id=GetObject';
    // The parts stand in alphabetical order, as the signature needs them.
    const request = `GET\n${path}\n${before}&${after}\nhost:${new URL(origin).host}\n\nhost\nUNSIGNED-PAYLOAD`;
    const digest = createHash('sha256').update(request, 'utf8').digest('hex');
    const signature = hmac(
      this.keyOf(identity.secretAccessKey, date),
      `AWS4-HMAC-SHA256\n${time}\n${scope}\n${digest}`,
    ).toString('hex');
    return `${origin}${path}?${before}&X-Amz-Signature=${signature}&${after}`;
  }

  private keyOf(secret: string, date: string): Buffer {
    const of = `${date}:${secret}`;
    if (this.daily?.of !== of)
      this.daily = {
        of,
        key: ['s3', 'aws4_request'].reduce(
          hmac,
          hmac(hmac(`AWS4${secret}`, date), this.place.region),
        ),
      };
    return this.daily.key;
  }
}
