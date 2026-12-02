import React from 'react';

interface NexvisionSocialLinksProps {
  compact?: boolean;
}

export const NexvisionSocialLinks: React.FC<NexvisionSocialLinksProps> = ({
  compact = false,
}) => {
  return (
    <div
      dir="ltr"
      className={`flex items-center justify-center gap-2.5 ${compact ? 'mt-2' : 'mt-2.5'}`}
    >
      <a
        href="https://www.facebook.com/oliverrpa1"
        target="_blank"
        rel="noopener noreferrer"
        title="Facebook — Oliverpa"
        aria-label="Facebook"
        className="group inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#130f21]/85 hover:bg-violet-500/20 border border-violet-300/15 hover:border-violet-400/50 text-violet-300/80 hover:text-white transition-all duration-200 shadow-sm hover:shadow-[0_6px_18px_-6px_rgba(139,92,246,0.6)] hover:-translate-y-0.5"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4 transition-transform duration-200 group-hover:scale-110"
          aria-hidden="true"
        >
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      </a>

      <a
        href="https://instagram.com/oliverpa.1"
        target="_blank"
        rel="noopener noreferrer"
        title="Instagram — Oliverpa"
        aria-label="Instagram"
        className="group inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#130f21]/85 hover:bg-violet-500/20 border border-violet-300/15 hover:border-violet-400/50 text-violet-300/80 hover:text-white transition-all duration-200 shadow-sm hover:shadow-[0_6px_18px_-6px_rgba(139,92,246,0.6)] hover:-translate-y-0.5"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4 transition-transform duration-200 group-hover:scale-110"
          aria-hidden="true"
        >
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      </a>
    </div>
  );
};
