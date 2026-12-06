import Link from 'next/link';

/**
 * The "Show more" control used by every paginated feed.
 *
 * `scroll={false}` is the important part. Next.js keeps scroll position by
 * default, but if the newly rendered page content is not already inside the
 * viewport it scrolls to the top of the first page element — so pressing
 * "Show more" at the bottom of the home feed threw the reader back to the top
 * and they had to scroll all the way down again. Disabling that keeps the reader
 * exactly where they were while the next page is appended below.
 *
 * Centralised so a new paginated feed cannot forget it.
 */
export function ShowMoreLink({
  href,
  label = 'Show more',
  testId = 'show-more',
}: {
  href: string;
  label?: string;
  testId?: string;
}) {
  return (
    <Link href={href} scroll={false} className="cc-btn" data-testid={testId}>
      {label}
    </Link>
  );
}
