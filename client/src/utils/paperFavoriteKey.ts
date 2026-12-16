export function paperFavoriteKey(paper: any): string {
  const doi = String(paper?.DOI || paper?.doi || '')
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .toLowerCase();
  if (doi) return `doi:${doi}`;

  const externalId = String(paper?.externalId || '').trim();
  if (externalId) return `source:${String(paper?.source || '').trim().toLowerCase()}:${externalId}`;

  const title = String(paper?.title || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const authors = (Array.isArray(paper?.authors) ? paper.authors : [])
    .map((author: unknown) => String(author).trim().replace(/\s+/g, ' ').toLowerCase())
    .join('|');
  return `title:${title}|${paper?.publicationYear || paper?.year || ''}|${authors}`;
}
