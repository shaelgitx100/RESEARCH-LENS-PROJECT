// Database model registry: import application records from this barrel so
// setup scripts and server code use the same Mongoose model instances.
export {
  AiFeatureResult,
  Analysis,
  LiteratureReviewDocument,
  Paper,
  Project,
  Question,
  Report,
  ResearchNotebook,
  User,
  Workspace,
} from '../model/index.js';
export { default as Annotation } from './Annotation.js';
export { default as Citation } from './Citation.js';
export { KnowledgeEdge } from './KnowledgeEdge.js';
export { KnowledgeNode } from './KnowledgeNode.js';
export { LiteratureReview } from './LiteratureReview.js';
export { Notification } from './Notification.js';
export { ResearchGap } from './ResearchGap.js';
export { Project as ResearchProject } from '../model/index.js';
export { Analysis as PaperAnalysis } from '../model/index.js';
export { Question as ResearchQuestion } from '../model/index.js';
export { Report as ResearchReport } from '../model/index.js';
