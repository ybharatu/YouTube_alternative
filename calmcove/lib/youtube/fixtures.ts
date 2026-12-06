/**
 * Demo-mode fixture dataset.
 *
 * Used only when YOUTUBE_API_KEY is not configured, so the app is still fully
 * usable and clearly labelled as demo mode. Every entry references a real,
 * public YouTube video id; the descriptive metadata here is a local fixture
 * (titles are the known public titles, while tags/topics are authored by
 * CalmCove to exercise the ranking). Nothing here is downloaded or proxied —
 * playback still goes through the official IFrame player.
 */
import type { NormalizedVideo } from './types';

interface FixtureSpec {
  youtubeId: string;
  title: string;
  channelYoutubeId: string;
  channelTitle: string;
  description: string;
  tags: string[];
  topic: string;
  categoryId: string;
  categoryName: string;
  ageDays: number;
  durationSeconds: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
}

const SPECS: FixtureSpec[] = [
  {
    youtubeId: 'jNQXAC9IVRw',
    title: 'Me at the zoo',
    channelYoutubeId: 'UC4QobU6STFB0P71PMvOGN5A',
    channelTitle: 'jawed',
    description: 'The first video ever uploaded to YouTube. A short, quiet clip at the zoo.',
    tags: ['history', 'archive', 'documentary', 'first video'],
    topic: 'learning',
    categoryId: '27',
    categoryName: 'Education',
    ageDays: 6400,
    durationSeconds: 19,
    viewCount: 350_000_000,
    likeCount: 3_000_000,
    commentCount: 400_000,
  },
  {
    youtubeId: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film',
    channelYoutubeId: 'UCk1ZtQNw3t5c2n7tQ9m1n2A',
    channelTitle: 'Blender',
    description: 'An open movie by the Blender Foundation. Gentle animation, no dialogue.',
    tags: ['animation', 'short film', 'open movie', 'nature'],
    topic: 'nature',
    categoryId: '1',
    categoryName: 'Film & Animation',
    ageDays: 3800,
    durationSeconds: 635,
    viewCount: 20_000_000,
    likeCount: 200_000,
    commentCount: 12_000,
  },
  {
    youtubeId: '5qap5aO4i9A',
    title: 'lofi hip hop radio - beats to relax/study to',
    channelYoutubeId: 'UCSJ4gkVC6NrvII8umztf0Ow',
    channelTitle: 'Lofi Girl',
    description: 'A long ambient mix for studying, reading or resting.',
    tags: ['lofi', 'ambient', 'study music', 'relax', 'sleep'],
    topic: 'calm',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 2200,
    durationSeconds: 0,
    viewCount: 90_000_000,
    likeCount: 1_400_000,
    commentCount: 60_000,
  },
  {
    youtubeId: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video)',
    channelYoutubeId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
    channelTitle: 'Rick Astley',
    description: 'The official music video.',
    tags: ['music', 'pop', '80s'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 5100,
    durationSeconds: 213,
    viewCount: 1_500_000_000,
    likeCount: 16_000_000,
    commentCount: 2_200_000,
  },
  {
    youtubeId: 'fJ9rUzIMcZQ',
    title: 'Queen - Bohemian Rhapsody (Official Video Remastered)',
    channelYoutubeId: 'UCiMhD4jzUqG-IgPzUmmytRQ',
    channelTitle: 'Queen Official',
    description: 'Remastered official video.',
    tags: ['music', 'rock', 'classic'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 4400,
    durationSeconds: 355,
    viewCount: 1_800_000_000,
    likeCount: 17_000_000,
    commentCount: 1_500_000,
  },
  {
    youtubeId: 'OPf0YbXqDm0',
    title: 'Mark Ronson - Uptown Funk (Official Video) ft. Bruno Mars',
    channelYoutubeId: 'UCJ2i3tWBtVCzMBEbs2n2mYQ',
    channelTitle: 'Mark Ronson',
    description: 'Official music video.',
    tags: ['music', 'funk', 'pop'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 4000,
    durationSeconds: 271,
    viewCount: 4_900_000_000,
    likeCount: 18_000_000,
    commentCount: 2_000_000,
  },
  {
    youtubeId: 'hT_nvWreIhg',
    title: 'OneRepublic - Counting Stars (Official Music Video)',
    channelYoutubeId: 'UCyB_2njZ0u2w9FmTPD8l5Rw',
    channelTitle: 'OneRepublic',
    description: 'Official music video.',
    tags: ['music', 'pop rock'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 4700,
    durationSeconds: 259,
    viewCount: 4_100_000_000,
    likeCount: 15_000_000,
    commentCount: 900_000,
  },
  {
    youtubeId: 'CevxZvSJLk8',
    title: 'Katy Perry - Roar (Official Video)',
    channelYoutubeId: 'UCYvmuw-JtVrTZQ-7Y4tH26w',
    channelTitle: 'Katy Perry',
    description: 'Official music video.',
    tags: ['music', 'pop'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 4500,
    durationSeconds: 269,
    viewCount: 3_900_000_000,
    likeCount: 14_000_000,
    commentCount: 800_000,
  },
  {
    youtubeId: '60ItHLz5WEA',
    title: 'Alan Walker - Faded',
    channelYoutubeId: 'UCJrOtniJ0-NWz37R30urifQ',
    channelTitle: 'Alan Walker',
    description: 'Official music video.',
    tags: ['music', 'electronic', 'ambient'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 3600,
    durationSeconds: 212,
    viewCount: 3_600_000_000,
    likeCount: 15_000_000,
    commentCount: 1_100_000,
  },
  {
    youtubeId: 'hY7m5jjJ9mM',
    title: 'Keyboard Cat! - THE ORIGINAL!',
    channelYoutubeId: 'UCU2u2F4m6Sb1nB0y7q1v3Yw',
    channelTitle: 'Charlie Schmidt',
    description: 'The original Keyboard Cat clip. A short, light-hearted classic.',
    tags: ['comedy', 'classic', 'cat', 'short'],
    topic: 'comedy',
    categoryId: '23',
    categoryName: 'Comedy',
    ageDays: 6900,
    durationSeconds: 55,
    viewCount: 80_000_000,
    likeCount: 600_000,
    commentCount: 90_000,
  },
  {
    youtubeId: '9bZkp7q19f0',
    title: 'PSY - GANGNAM STYLE (강남스타일) M/V',
    channelYoutubeId: 'UCrDkAvwZum-UTjHmzDI2iIw',
    channelTitle: 'officialpsy',
    description: 'Official music video.',
    tags: ['music', 'pop', 'dance'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 5000,
    durationSeconds: 253,
    viewCount: 5_200_000_000,
    likeCount: 27_000_000,
    commentCount: 5_000_000,
  },
  {
    youtubeId: 'kJQP7kiw5Fk',
    title: 'Luis Fonsi - Despacito ft. Daddy Yankee',
    channelYoutubeId: 'UCxoq-PAQeAdk_zyg8YS0JqA',
    channelTitle: 'Luis Fonsi',
    description: 'Official music video.',
    tags: ['music', 'latin', 'pop'],
    topic: 'music',
    categoryId: '10',
    categoryName: 'Music',
    ageDays: 3400,
    durationSeconds: 282,
    viewCount: 8_500_000_000,
    likeCount: 50_000_000,
    commentCount: 3_000_000,
  },
];

/** Channel records implied by the fixture set. */
export const FIXTURE_CHANNELS = [...new Map(SPECS.map((s) => [s.channelYoutubeId, {
  youtubeId: s.channelYoutubeId,
  title: s.channelTitle,
  description: null as string | null,
  thumbnailUrl: null as string | null,
  uploadsId: null as string | null,
  topic: s.topic,
}])).values()];

/** Fixture videos as normalised records, dated relative to `now`. */
export function fixtureVideos(now = new Date()): NormalizedVideo[] {
  return SPECS.map((s) => ({
    youtubeId: s.youtubeId,
    title: s.title,
    description: s.description,
    channelYoutubeId: s.channelYoutubeId,
    channelTitle: s.channelTitle,
    publishedAt: new Date(now.getTime() - s.ageDays * 24 * 60 * 60 * 1000),
    durationSeconds: s.durationSeconds || null,
    viewCount: s.viewCount,
    likeCount: s.likeCount,
    commentCount: s.commentCount,
    thumbnailUrl: `https://i.ytimg.com/vi/${s.youtubeId}/hqdefault.jpg`,
    categoryId: s.categoryId,
    categoryName: s.categoryName,
    tags: s.tags,
    defaultLanguage: 'en',
    hasCaptions: false,
    isFixture: true,
    channelThumbnailUrl: null,
    uploadsId: null,
    topic: s.topic,
  }));
}

/** Suggested interest topics offered during onboarding in demo mode. */
export const SUGGESTED_TOPICS: readonly string[] = [
  'nature', 'music', 'learning', 'craft', 'food', 'calm', 'space', 'technology',
];
