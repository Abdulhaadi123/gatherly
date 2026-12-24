-- Whether Premium members may write to somebody on Meet before the two have matched.
ALTER TABLE "user_settings" ADD COLUMN "messagesBeforeMatch" BOOLEAN NOT NULL DEFAULT true;
