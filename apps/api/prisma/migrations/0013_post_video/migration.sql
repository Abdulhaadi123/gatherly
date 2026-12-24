-- A post may carry one video; its picture, if any, is then the poster.
ALTER TABLE "posts" ADD COLUMN "videoKey" TEXT;
