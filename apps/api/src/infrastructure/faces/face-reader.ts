/** What is known about one face in a picture. It lives in memory for as long as a check takes. */
export interface Face {
  /** 128 numbers; two pictures of the same person give numbers that lie close together. */
  descriptor: number[];
  /** How far the head is turned: 0 straight ahead, above 0 to the person's own left. */
  turn: number;
  /** Width of the face as a part of the picture's width. */
  size: number;
}

/** Port for finding and describing the faces in a picture. */
export abstract class FaceReader {
  /** The faces in a picture, largest first. Throws when the picture cannot be read in time. */
  abstract read(picture: Buffer): Promise<Face[]>;
}

/** How unlike two faces are: 0 is the same picture, above 0.6 is usually somebody else. */
export function faceDistance(a: Face, b: Face): number {
  return Math.hypot(...a.descriptor.map((value, at) => value - (b.descriptor[at] ?? 0)));
}
