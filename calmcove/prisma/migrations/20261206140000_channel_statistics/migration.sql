-- Channel authority signals for ranking quality.
ALTER TABLE "YouTubeChannel" ADD COLUMN "subscriberCount" INTEGER;
ALTER TABLE "YouTubeChannel" ADD COLUMN "channelVideoCount" INTEGER;
ALTER TABLE "YouTubeChannel" ADD COLUMN "channelViewCount" BIGINT;
ALTER TABLE "YouTubeChannel" ADD COLUMN "statsCachedAt" DATETIME;
