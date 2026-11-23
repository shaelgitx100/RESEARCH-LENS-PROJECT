// Compatibility export for older services. All project reads and writes now
// use the canonical Project model and collection.
export { Project as ResearchProject, Project as default } from '../model/index.js';
