import type { Metadata } from 'next';
import './globals.css';
import TopBar from './components/TopBar';

export const metadata: Metadata = {
  title: 'Smart Hospital Resource Allocation',
  description: 'Realtime hospital resource orchestration',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">
        <TopBar />
        {children}
      </body>
    </html>
  );
}
