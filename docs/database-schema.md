# ResearchLens database schema

MongoDB collections are created from Mongoose models in `server/src/model/index.ts` and `server/src/Models/`. Models use timestamps unless stated otherwise. Account-owned documents carry `ownerId` and API queries scope records to that account. `Project` in `server/src/model/index.ts` is the canonical project model; the legacy `ResearchProject` import now aliases it.

## Database code by folder

- `server/src/Config/` loads environment settings and owns the single shared MongoDB connection.
- `server/src/model/` defines core account, workspace, project, paper, analysis, question, report, notebook, and literature-review document schemas.
- `server/src/Models/` contains feature-specific models and the model registry barrel used by database setup scripts.
- `server/src/Services/` contains data access and business logic; it reuses the shared models and connection.
- `server/src/migrations/` contains the idempotent collection/index setup and the legacy project migration.
- `client/` and `api/` must call the backend; they must not connect directly to MongoDB or contain database credentials.

| Model | Main fields | Relationships and indexes |
| --- | --- | --- |
| `User` | name, email, passwordHash, role | Unique email; password hash is never returned from account endpoints |
| `Workspace` | name, isDefault, profile (name, institution, bio, avatar), ownerId | Researcher profile fields and avatar are scoped to this workspace; unique workspace name per owner |
| `Project` | title, topic, description, objectives (string array), keywords, domain, status, isDemo, guided | `ownerId` and `workspaceId` indexed; `ownerId` references `User` |
| `Paper` | title, authors, abstract, publicationYear, venue, DOI, source, keywords, URL, notes, extractedText | `ownerId` and `projectId` indexed |
| `Analysis` | paperId, researchObjective, methodology, datasets, findings, limitations, futureWork, contributions, confidence | `ownerId` and `paperId` indexed |
| `Question` | question, motivation, relatedGapId, supportingPaperIds, proposedMethodology, feasibility, status | `ownerId` indexed |
| `Report` | projectId, title, reportContent, references | `ownerId` indexed |

Feature model modules also define `Citation`, `Annotation`, and `ResearchGap`. Keep these documents owner-scoped in API queries and avoid exposing extracted PDF text in list endpoints unless needed.

The former `researchprojects` collection is migrated with `npm run migrate:projects`. The migration preserves project IDs and leaves the source collection intact. Back up the database before running any schema/data migration.

## Data notes

- MongoDB ObjectIds are used for users, projects, papers, and analyses.
- Account identity and login remain on `User`; researcher profile details are stored on `Workspace`, so a newly created workspace starts with a blank profile.
- A paper can be manually added or associated with an uploaded PDF. Extracted PDF text is capped at 500,000 characters.
- Publication metadata from external indexes should retain its source and identifier so researchers can verify records against the original provider.
- Research gaps and AI-generated content are suggestions, not evidence of novelty. Persist supporting references when implementing automated gap analysis.
