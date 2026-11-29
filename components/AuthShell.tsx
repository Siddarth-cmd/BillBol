import type { ReactNode } from 'react';
import Image from 'next/image';
import Brand from './Brand';
import MarketingPreview from './MarketingPreview';
import { ThemeToggle } from './Theme';

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="os-auth">
      <aside className="os-auth-story" aria-hidden="true">
        <Image
          src="/brand/workshop-roadster.webp"
          alt=""
          fill
          sizes="(max-width: 780px) 100vw, 55vw"
          priority
        />
        <div className="os-auth-copy">
          <Brand theme="dark" size="lg" />
          <h2>
            Your voice.
            <br />
            Your garage.
          </h2>
          <p>Turn every repair into a record. Every record into revenue.</p>
          <div className="os-auth-preview">
            <MarketingPreview compact />
          </div>
        </div>
      </aside>
      <div className="work os-auth-form-col">
        <div className="os-auth-tools">
          <ThemeToggle />
        </div>
        {children}
      </div>
    </main>
  );
}
