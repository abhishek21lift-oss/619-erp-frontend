'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => { console.error(error); }, [error]);

  return (
    // lang, because this component supplies the whole document. It is the
    // page shown when the root layout itself has thrown, so nothing else is
    // there to declare it — and it is the one page where a user is already
    // confused.
    <html lang="en">
      <body style={{ margin: 0, fontFamily: 'Inter, sans-serif', background: 'var(--gray-100)' }}>
        <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: 'var(--red-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--red-600)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--gray-900)', margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: 'var(--gray-500)', maxWidth: 400, margin: '0 0 24px', lineHeight: 1.6 }}>
            A critical error occurred. Please try again or contact support.
          </p>
          <button onClick={reset}
            style={{ padding: '12px 24px', background: 'var(--red-600)', color: '#fff', borderRadius: 10, fontSize: 14, fontWeight: 700, border: 'none', cursor: 'pointer', boxShadow: '0 4px 14px rgb(var(--rgb-red-600) / 0.35)' }}>
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
