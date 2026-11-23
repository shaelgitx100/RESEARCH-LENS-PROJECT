/* global use, db, printjson */
// ResearchLens MongoDB Playground setup.
// Connect this Playground to the same Atlas cluster configured by server/.env.
// The current MONGODB_URI has no database path, so Mongoose uses "test".
// If you change the URI to end in /researchlens, change this name to researchlens too.

const databaseName = "test";
use(databaseName);

// These are the canonical collection names derived from the Mongoose models.
// The legacy "researchprojects" collection is intentionally not created here;
// run `npm run migrate:projects` to copy its records into "projects" first.
const researchLensCollections = [
  "users",
  "workspaces",
  "projects",
  "paper",
  "analyses",
  "aifeatureresults",
  "questions",
  "reports",
  "researchnotebooks",
  "literaturereviewdocuments",
  "literaturereviews",
  "researchgaps",
  "citations",
  "annotations",
  "knowledgenodes",
  "knowledgeedges",
  "notifications",
];

const existingCollections = new Set(db.getCollectionNames());
const createdCollections = [];
const alreadyPresent = [];

for (const collectionName of researchLensCollections) {
  if (existingCollections.has(collectionName)) {
    alreadyPresent.push(collectionName);
    continue;
  }

  db.createCollection(collectionName);
  createdCollections.push(collectionName);
}

// Mongoose creates and maintains the schema indexes when the app connects.
// This script intentionally creates no sample users, papers, or research data.
printjson({
  database: db.getName(),
  createdCollections,
  alreadyPresent,
  note: "Existing collections and records were left unchanged. Restart the ResearchLens API and verify /api/health.",
});
