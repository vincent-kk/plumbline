/** Whether GitHub allows a text as the name of an owner or a repository. */
export function isRepositoryName(text: string): boolean {
  return /^[A-Za-z0-9._-]+$/.test(text) && text !== '.' && text !== '..';
}
