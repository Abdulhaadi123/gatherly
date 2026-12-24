-- The face check is compared by our own server first; a person only looks when it is not sure.
CREATE TYPE "FaceCheckProblem" AS ENUM ('NO_FACE', 'MANY_FACES', 'MOVES_MISSED');

ALTER TABLE "face_verifications"
    ADD COLUMN "frameKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "automatic" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "distance" DOUBLE PRECISION,
    ADD COLUMN "problem" "FaceCheckProblem";
UPDATE "face_verifications" SET "frameKeys" = ARRAY["selfieKey"] WHERE "selfieKey" IS NOT NULL;
ALTER TABLE "face_verifications" DROP COLUMN "selfieKey";
