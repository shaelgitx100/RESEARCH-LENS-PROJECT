/*
 * From Uiverse.io by OnlyCodeChannel - https://uiverse.io/OnlyCodeChannel/ugly-penguin-43
 * MIT License, Copyright (c) OnlyCodeChannel (Amine Saradouni)
 */
import { useRef } from 'react';
import { X } from 'lucide-react';

interface LiteratureSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  totalCount: number;
  filteredCount: number;
}

export default function LiteratureSearchBar({
  value,
  onChange,
  totalCount,
  filteredCount,
}: LiteratureSearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const trimmed = value.trim();

  return (
    <section className="panel uiverse-library-search-panel" aria-label="Search your literature library">
      <div className="uiverse-library-search-box">
        <input
          ref={inputRef}
          className="uiverse-library-search-input"
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search by title, author, topic, abstract…"
          aria-label="Search papers by title, author, topic, or abstract"
        />

        {value && (
          <button
            type="button"
            className="uiverse-library-search-clear"
            onClick={() => {
              onChange('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
          >
            <X size={15} />
          </button>
        )}

        <button
          type="button"
          className="uiverse-library-search-btn"
          onClick={() => inputRef.current?.focus()}
          aria-label="Search papers"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="29" height="29" viewBox="0 0 29 29" fill="none" aria-hidden="true">
            <g clipPath="url(#uiverse_clip0_2_17)">
              <g filter="url(#uiverse_filter0_d_2_17)">
                <path
                  d="M23.7953 23.9182L19.0585 19.1814M19.0585 19.1814C19.8188 18.4211 20.4219 17.5185 20.8333 16.5251C21.2448 15.5318 21.4566 14.4671 21.4566 13.3919C21.4566 12.3167 21.2448 11.252 20.8333 10.2587C20.4219 9.2653 19.8188 8.36271 19.0585 7.60242C18.2982 6.84214 17.3956 6.23905 16.4022 5.82759C15.4089 5.41612 14.3442 5.20435 13.269 5.20435C12.1938 5.20435 11.1291 5.41612 10.1358 5.82759C9.1424 6.23905 8.23981 6.84214 7.47953 7.60242C5.94407 9.13789 5.08145 11.2204 5.08145 13.3919C5.08145 15.5634 5.94407 17.6459 7.47953 19.1814C9.01499 20.7168 11.0975 21.5794 13.269 21.5794C15.4405 21.5794 17.523 20.7168 19.0585 19.1814Z"
                  stroke="white"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  shapeRendering="crispEdges"
                />
              </g>
            </g>
            <defs>
              <filter
                id="uiverse_filter0_d_2_17"
                x="-0.418549"
                y="3.70435"
                width="29.7139"
                height="29.7139"
                filterUnits="userSpaceOnUse"
                colorInterpolationFilters="sRGB"
              >
                <feFlood floodOpacity="0" result="BackgroundImageFix" />
                <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha" />
                <feOffset dy="4" />
                <feGaussianBlur stdDeviation="2" />
                <feComposite in2="hardAlpha" operator="out" />
                <feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0" />
                <feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_17" />
                <feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_17" result="shape" />
              </filter>
              <clipPath id="uiverse_clip0_2_17">
                <rect width="28.0702" height="28.0702" fill="white" transform="translate(0.403503 0.526367)" />
              </clipPath>
            </defs>
          </svg>
        </button>
      </div>

      <div className="library-search-summary" aria-live="polite">
        <span className="library-search-summary-dot" aria-hidden="true" />
        {trimmed ? (
          <>
            <strong>{filteredCount}</strong> of {totalCount} papers match <span>“{trimmed}”</span>
          </>
        ) : (
          <>
            <strong>{totalCount}</strong> {totalCount === 1 ? 'paper' : 'papers'} in your library
          </>
        )}
      </div>
    </section>
  );
}
