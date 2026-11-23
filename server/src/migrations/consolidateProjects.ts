import mongoose from 'mongoose';
import { env } from '../Config/env.js';
import { Project } from '../model/index.js';

type LegacyProject = {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  title: string;
  topic?: string;
  description?: string;
  objectives?: string[] | string;
  keywords?: string[];
  domain?: string;
  status?: string;
  workspaceId?: mongoose.Types.ObjectId;
  isDemo?: boolean;
  guided?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

function normalizeObjectives(value: LegacyProject['objectives']): string[] {
  const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/) : [];
  return values.map((item) => item.trim()).filter(Boolean).slice(0, 15);
}

async function main(): Promise<void> {
  if (!env.mongodbUri) throw new Error('MONGODB_URI is not configured.');
  await mongoose.connect(env.mongodbUri);

  const existingCollections = await mongoose.connection.db!.listCollections(
    { name: 'researchprojects' },
    { nameOnly: true },
  ).toArray();
  if (!existingCollections.length) {
    console.log('No legacy researchprojects collection found; nothing to migrate.');
    return;
  }

  const legacyCollection = mongoose.connection.collection<LegacyProject>('researchprojects');
  const canonicalCollection = Project.collection;
  const legacyProjects = await legacyCollection.find({}).toArray();
  const ids = legacyProjects.map((project) => project._id);
  const existingProjects = ids.length
    ? await canonicalCollection.find({ _id: { $in: ids } }, { projection: { _id: 1, ownerId: 1, title: 1 } }).toArray()
    : [];
  const existingById = new Map(existingProjects.map((project) => [String(project._id), project]));

  const ownerConflicts = legacyProjects.filter((legacy) => {
    const existing = existingById.get(String(legacy._id));
    return existing && (
      String(existing.ownerId) !== String(legacy.ownerId)
      || (existing.title && legacy.title && existing.title !== legacy.title)
    );
  });
  if (ownerConflicts.length) {
    throw new Error(
      `${ownerConflicts.length} project ID collision(s) have conflicting owner or title data. No legacy projects were migrated; review the collision before retrying.`,
    );
  }

  let migrated = 0;
  let alreadyPresent = 0;
  for (const legacy of legacyProjects) {
    if (existingById.has(String(legacy._id))) {
      alreadyPresent += 1;
      continue;
    }

    await canonicalCollection.insertOne({
      _id: legacy._id,
      ownerId: legacy.ownerId,
      ...(legacy.workspaceId ? { workspaceId: legacy.workspaceId } : {}),
      title: legacy.title,
      topic: legacy.topic || '',
      description: legacy.description || '',
      objectives: normalizeObjectives(legacy.objectives),
      keywords: legacy.keywords || [],
      domain: legacy.domain || '',
      status: legacy.status || 'planning',
      isDemo: legacy.isDemo ?? false,
      guided: legacy.guided ?? false,
      createdAt: legacy.createdAt || new Date(),
      updatedAt: legacy.updatedAt || new Date(),
    });
    migrated += 1;
  }

  console.log(JSON.stringify({
    migrated,
    alreadyPresent,
    legacyCollectionRetained: true,
    note: 'Project IDs were preserved. The legacy collection and its documents were not deleted.',
  }, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error('Project migration stopped:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
