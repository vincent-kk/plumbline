/** The help of the program. */
export const USAGE = `Tells where code comes from, by pull request. Answers of GitHub are kept, in the cache of the Plumbline extension.

  plumbline-cli trace <file>[:<line>[-<line>]]   the pull requests that these lines come from
  plumbline-cli pulls <commit or range>...       the pull request of each commit; a range is written as v1.0.0..HEAD
  plumbline-cli landed <commit>...               the merges that brought a commit into a branch

  --into <branch>   for landed: the branch; HEAD without it
  --json            one line of JSON
  --offline         ask GitHub nothing; what is stored and the local history count
  --version, --help

GitHub is asked with the sign-in of gh: gh auth login, and for a GitHub Enterprise server gh auth login --hostname <server>.
It ends with 0 for an answer, 1 when git fails or something is not there, and 2 for a command that is not understood.`;

/** What is said after a fault in the command. */
export const SEE_HELP = 'plumbline-cli --help tells how it is used.';
