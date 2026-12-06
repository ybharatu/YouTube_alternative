import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CalmCove — a calm-first video feed',
  description:
    'CalmCove plays real YouTube videos through the official embedded player, but ranks them with its own calm-first algorithm: less outrage, less clickbait, less of the same thing over and over.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
