# Google Scholar search portal

ResearchLens opens live Google Scholar searches in a new tab. It does not retrieve Scholar results, generate result cards, call a search API, or scrape Google Scholar.

## Use

1. Open **Paper discovery** and select **Google Scholar**.
2. Enter a topic, title, keyword, or author; optionally set filters or expand **Advanced search**.
3. Select **Search Scholar**. If the browser blocks the tab, use the displayed **Open last search in Google Scholar** link.

Quick-search suggestions populate the query without submitting it. Recent query history exists only in the current portal session and can be cleared.

## URL builder

`client/src/features/google-scholar/googleScholarUrlBuilder.ts` creates an HTTPS `https://scholar.google.com/scholar` URL using `URLSearchParams`.

| Control | Scholar parameter |
| --- | --- |
| Search query | `q` |
| Interface language | `hl` |
| Published since | `as_ylo` |
| Published until | `as_yhi` |
| Sort by date | `scisbd=1` |
| Exact phrase | `as_epq` |
| Author | `as_sauthors` |
| Publication | `as_publication` |
| Include any listed words | `as_oq` |
| Exclude words | Negative terms appended to `q` |

Google Scholar displays and controls all live results. Browser popup settings may block automatic new tabs, so the portal also provides a normal external link after a valid search is submitted.
