import { createDocumentStates } from './createDocumentStates';

/**
 * Those of this window. They are here for the whole module, since VS Code asks for a document by its address alone, and
 * the features that open one do not know what gives its text.
 */
export const documentStates = createDocumentStates();
