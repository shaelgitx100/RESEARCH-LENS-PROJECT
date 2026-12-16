import { Heart, Trash2 } from 'lucide-react';

export interface FavoritePaperEntry {
  key: string;
  paper: any;
}

export default function FavoritePapersSection({
  favorites,
  onRemove,
}: {
  favorites: FavoritePaperEntry[];
  onRemove: (key: string) => void;
}) {
  return (
    <section className="panel paper-favorites-section" aria-labelledby="paper-favorites-heading">
      <div className="paper-favorites-heading">
        <div>
          <div className="section-kicker"><Heart size={13} fill="currentColor" /> YOUR READING SHORTLIST</div>
          <h2 id="paper-favorites-heading">Favorite papers <span>{favorites.length}</span></h2>
          <p>Keep important discoveries close. Favorites are saved in this workspace.</p>
        </div>
      </div>
      {favorites.length ? (
        <div className="paper-favorites-grid">
          {favorites.map(({ key, paper }) => (
            <article className="paper-favorite-card" key={key}>
              <div className="paper-favorite-card-top">
                <Heart size={16} fill="currentColor" aria-hidden="true" />
                <button type="button" className="paper-favorite-remove" onClick={() => onRemove(key)} aria-label={`Remove ${paper.title} from favorites`} title="Remove favorite">
                  <Trash2 size={15} />
                </button>
              </div>
              <h3>{paper.publicationUrl && /^https?:\/\//i.test(paper.publicationUrl)
                ? <a href={paper.publicationUrl} target="_blank" rel="noopener noreferrer">{paper.title}</a>
                : paper.title}</h3>
              <p className="paper-favorite-authors">{paper.authors?.length ? paper.authors.slice(0, 4).join(', ') : 'Authors unavailable'}</p>
              <div className="paper-favorite-meta">{[paper.publicationYear || paper.year, paper.venue, paper.source].filter(Boolean).join(' · ') || 'Publication details unavailable'}</div>
              {paper.abstract && <p className="paper-favorite-abstract">{paper.abstract}</p>}
            </article>
          ))}
        </div>
      ) : (
        <div className="paper-favorites-empty"><Heart size={17} /><span>No favorites yet. Use the heart on a discovery result or library paper to add one here.</span></div>
      )}
    </section>
  );
}
