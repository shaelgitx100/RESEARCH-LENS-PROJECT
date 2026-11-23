import mongoose from 'mongoose';
import { env } from '../Config/env.js';
import {
  AiFeatureResult, Analysis, Annotation, Citation, KnowledgeEdge, KnowledgeNode,
  LiteratureReview, LiteratureReviewDocument, Notification, Paper, Project,
  Question, Report, ResearchGap, ResearchNotebook, User, Workspace,
} from '../Models/index.js';

const models = [
  User, Workspace, Project, Paper, Analysis, AiFeatureResult, Question, Report,
  ResearchNotebook, LiteratureReviewDocument, Citation, Annotation, ResearchGap,
  KnowledgeNode, KnowledgeEdge, LiteratureReview, Notification,
];

async function main(): Promise<void> {
  if (!env.mongodbUri) throw new Error('MONGODB_URI is not configured.');
  await mongoose.connect(env.mongodbUri);
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB connected without selecting a database.');

  const existing = new Set(
    (await database.listCollections({}, { nameOnly: true }).toArray()).map(({ name }) => name),
  );
  const created: string[] = [];
  for (const model of models) {
    const collectionName = model.collection.name;
    if (existing.has(collectionName)) continue;
    await database.createCollection(collectionName);
    existing.add(collectionName);
    created.push(collectionName);
  }

  for (const model of models) await model.createIndexes();

  console.log(JSON.stringify({
    database: database.databaseName,
    collectionsCreated: created,
    collectionsChecked: models.map((model) => model.collection.name),
    indexesEnsured: models.length,
    note: 'Existing collections and documents were preserved; no indexes were dropped.',
  }, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error('Database setup stopped:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
