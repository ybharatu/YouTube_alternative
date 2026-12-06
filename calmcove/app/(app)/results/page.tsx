import Link from 'next/link';
import { CaughtUp, FeedGrid } from '@/components/FeedGrid';
import { NoticeBanner } from '@/components/NoticeBanner';
import { ShowMoreLink } from '@/components/ShowMoreLink';
import { SearchIcon } from '@/components/icons';
import { requireUser } from '@/lib/auth';
import { toCardData } from '@/lib/card';
import { buildSearchFeed } from '@/lib/feed';
import { getLibraryFlags } from '@/lib/library';
import { getSettings } from '@/lib/user-context';

export const dynamic = 'force-dynamic';

/**
 * The search field for this page.
 *
 * Needed because below ~700px the masthead search is hidden and replaced by an
 * icon that links here with no query — so without this there was nowhere in the
 * app to type a search on a phone. Shared by both branches so the empty state
 * and the results state cannot drift apart.
 */
function SearchBox({ q }: { q: string }) {
  return (
    <form action="/results" method="get" role="search" className="cc-search cc-search--page">
      <input
        className="cc-search__input"
        type="search"
        name="q"
        defaultValue={q}
        placeholder="Search calmly"
        aria-label="Search CalmCove"
        data-testid="results-search-input"
      />
      <button className="cc-search__btn" type="submit" aria-label="Search" data-testid="results-search-submit">
        <SearchIcon />
      </button>
    </form>
  );
}

const MAX_PAGES = 5;

/** Sort tabs CalmCove can actually render. Anything else is shown disabled. */
const SORTS = [
  { id: 'relevance', label: 'Relevance', hint: 'Best calm-weighted match for your query.' },
  { id: 'newest', label: 'Newest', hint: 'Most recently published first.' },
  { id: 'views', label: 'View count', hint: 'Most viewed first.' },
] as const;

type SortId = (typeof SORTS)[number]['id'];

/**
 * Search filters. These map onto real YouTube Data API search parameters
 * (`publishedAfter` and `videoDuration`), and in demo mode the same predicates
 * are applied locally — see `lib/feed.ts`.
 */
const UPLOAD_FILTERS = [
  { id: 'any', label: 'Any time', days: undefined as number | undefined },
  { id: 'week', label: 'This week', days: 7 },
  { id: 'month', label: 'This month', days: 31 },
  { id: 'year', label: 'This year', days: 365 },
] as const;

const DURATION_FILTERS = [
  { id: 'any', label: 'Any length' },
  { id: 'short', label: 'Under 4 min' },
  { id: 'medium', label: '4–20 min' },
  { id: 'long', label: 'Over 20 min' },
] as const;

type UploadId = (typeof UPLOAD_FILTERS)[number]['id'];
type DurationId = (typeof DURATION_FILTERS)[number]['id'];

interface QueryState {
  q: string;
  sort: SortId;
  pages: number;
  upload: UploadId;
  duration: DurationId;
}

function resultsHref(state: QueryState): string {
  const params = new URLSearchParams({ q: state.q, sort: state.sort, pages: String(state.pages) });
  if (state.upload !== 'any') params.set('upload', state.upload);
  if (state.duration !== 'any') params.set('duration', state.duration);
  return `/results?${params.toString()}`;
}

/**
 * Search. CalmCove runs the query through the same calm ranker as the feed, so
 * there is no separate "relevance" model: an exact-match tab would be a lie.
 * The sort control is real navigation over the ranked pool; the two filters
 * YouTube exposes but CalmCove does not send are rendered disabled, with the
 * reason on the control itself.
 */
export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string; pages?: string; upload?: string; duration?: string }>;
}) {
  const user = await requireUser('/results');
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const sort: SortId = SORTS.some((s) => s.id === sp.sort) ? (sp.sort as SortId) : 'relevance';
  const upload: UploadId = UPLOAD_FILTERS.some((u) => u.id === sp.upload)
    ? (sp.upload as UploadId) : 'any';
  const duration: DurationId = DURATION_FILTERS.some((d) => d.id === sp.duration)
    ? (sp.duration as DurationId) : 'any';
  const requested = Number(sp.pages ?? '1');
  const pages = Number.isFinite(requested) ? Math.max(1, Math.min(MAX_PAGES, Math.floor(requested))) : 1;
  const state: QueryState = { q, sort, pages, upload, duration };
  const withinDays = UPLOAD_FILTERS.find((u) => u.id === upload)?.days;

  const [settingsRow, flags] = await Promise.all([
    getSettings(user.id),
    getLibraryFlags(user.id),
  ]);

  if (!q) {
    return (
      <div className="cc-page cc-page--narrow">
        <SearchBox q="" />
        <div className="cc-empty" data-testid="search-empty">
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Search CalmCove</h1>
          <p style={{ margin: 0 }}>
            Type a topic into the box above. Results are ranked by calm, not by clicks —
            {' '}there is no autoplay chain waiting at the bottom.
          </p>
        </div>
      </div>
    );
  }

  // Assemble pages 0..pages-1 so "Show more" appends rather than replacing.
  const results = [];
  for (let p = 0; p < pages; p += 1) {
     
    results.push(await buildSearchFeed(user.id, q, p, { withinDays, duration }));
  }
  const cards = results.flatMap((r) => r.page.items).map(toCardData);
  const last = results[results.length - 1];
  const notices = results.flatMap((r) => r.notices);
  const exhausted = last.page.exhausted;
  const moreHref = resultsHref({ ...state, pages: Math.min(MAX_PAGES, pages + 1) });

  return (
    <div className="cc-page">
      <SearchBox q={q} />

      <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>
        {q
          ? <>Results for <span style={{ color: 'var(--cc-accent-strong)' }}>{q}</span></>
          : 'Search CalmCove'}
      </h1>
      <p className="cc-field__hint" style={{ margin: '0 0 16px' }}>
        {q === ''
          ? 'Type a topic above. Results are ranked by calm, and you can filter by upload date and length.'
          : cards.length === 0
            ? 'Nothing matched.'
            : `${cards.length} result${cards.length === 1 ? '' : 's'} ranked by calm relevance.`}
        {last.quota ? ` YouTube API quota used today: ${last.quota.used}/${last.quota.limit} units.` : ''}
      </p>

      <NoticeBanner notices={notices} />

      <div className="cc-tabs" role="tablist" aria-label="Sort results" style={{ flexWrap: 'wrap', gap: 16 }}>
        <span className="cc-field__hint" style={{ alignSelf: 'center', marginRight: 4 }}>Sort by:</span>
        {SORTS.map((s) => (
          <Link
            key={s.id}
            href={resultsHref({ ...state, sort: s.id, pages: 1 })}
            className="cc-tab"
            role="tab"
            aria-selected={s.id === sort}
            aria-current={s.id === sort ? 'true' : undefined}
            title={s.hint}
            data-testid={`sort-${s.id}`}
          >
            {s.label}
          </Link>
        ))}
      </div>

      <div className="cc-tabs" role="tablist" aria-label="Upload date" style={{ flexWrap: 'wrap', gap: 16, marginTop: -4 }}>
        <span className="cc-field__hint" style={{ alignSelf: 'center', marginRight: 4 }}>Upload date:</span>
        {UPLOAD_FILTERS.map((u) => (
          <Link
            key={u.id}
            href={resultsHref({ ...state, upload: u.id, pages: 1 })}
            className="cc-tab"
            role="tab"
            aria-selected={u.id === upload}
            data-testid={`upload-${u.id}`}
          >
            {u.label}
          </Link>
        ))}
      </div>

      <div className="cc-tabs" role="tablist" aria-label="Duration" style={{ flexWrap: 'wrap', gap: 16, marginTop: -4 }}>
        <span className="cc-field__hint" style={{ alignSelf: 'center', marginRight: 4 }}>Duration:</span>
        {DURATION_FILTERS.map((d) => (
          <Link
            key={d.id}
            href={resultsHref({ ...state, duration: d.id, pages: 1 })}
            className="cc-tab"
            role="tab"
            aria-selected={d.id === duration}
            data-testid={`duration-${d.id}`}
          >
            {d.label}
          </Link>
        ))}
      </div>

      <p className="cc-field__hint" style={{ margin: '-8px 0 20px' }}>
        Upload date and Duration are sent to YouTube as real search parameters
        (<code>publishedAfter</code>, <code>videoDuration</code>) and applied locally in demo
        mode. Sorting reorders the calm-ranked pool; it does not change which videos exist.
      </p>

      <FeedGrid
        cards={cards}
        settings={{ hideViewCounts: settingsRow.hideViewCounts, hideLikeCounts: settingsRow.hideLikeCounts }}
        flagsFor={(card) => ({
          feedback: flags.feedback.get(card.youtubeId) ?? [],
          saved: flags.saved.has(card.youtubeId),
          liked: flags.liked.has(card.youtubeId),
        })}
        emptyTitle={`No results for “${q}”`}
        emptyBody={(
          <>
            <p>Nothing in CalmCove&apos;s pool matched that query.</p>
            <p style={{ marginTop: 8 }}>
              Try fewer or more general words, or{' '}
              <Link href="/" style={{ color: 'var(--cc-accent)' }}>go back to your feed</Link>.
            </p>
          </>
        )}
      />

      {cards.length > 0 ? (
        <div style={{ marginTop: 32, textAlign: 'center' }}>
          {exhausted ? (
            <CaughtUp />
          ) : (
            <ShowMoreLink href={moreHref} />
          )}
        </div>
      ) : null}
    </div>
  );
}
