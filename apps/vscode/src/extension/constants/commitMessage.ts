/** Who can write a commit message, by the values of `plumbline.commitMessage.provider`. */
export const PROVIDER = {
  /** Nobody is chosen yet: the button is there, and its first press asks. */
  ask: 'ask',
  /** The user wants no button. */
  off: 'off',
  claude: 'claude',
  codex: 'codex',
  anthropicKey: 'anthropic-key',
  openaiKey: 'openai-key',
} as const;

/** Where VS Code keeps the API key of each one that needs a key, in its `SecretStorage`. */
export const KEY_PLACE: Readonly<Partial<Record<string, string>>> = {
  [PROVIDER.anthropicKey]: 'plumbline.commitMessage.anthropicKey',
  [PROVIDER.openaiKey]: 'plumbline.commitMessage.openaiKey',
};

/** The settings for commit messages, as VS Code's own page of them looks for them. */
export const MESSAGE_SETTINGS = 'plumbline.commitMessage';

/** Is true while a message is being written; the manifest shows the button that stops it then. */
export const WRITING_CONTEXT_KEY = 'plumbline.writingCommitMessage';

/** What each of them is called in a message. */
export const PROVIDER_NAME = {
  claude: 'Claude',
  codex: 'Codex',
  'anthropic-key': 'Anthropic API',
  'openai-key': 'OpenAI API',
} as const;

/** To whom each of them sends what it is asked. */
export const PROVIDER_MAKER = {
  claude: 'Anthropic',
  codex: 'OpenAI',
  'anthropic-key': 'Anthropic',
  'openai-key': 'OpenAI',
} as const;

/** What is said about commit messages; draft texts that may change. */
export const MESSAGE_TEXT = {
  choose: {
    /** Above every list and field. */
    title: 'Commit Messages',
    provider: 'Who writes your commit messages?',
    /** Beside each of them. */
    subscription: 'With your subscription, through its own program',
    /** Beside those that need a key, and after their maker in the first list. */
    byUse: 'Paid for by use, with a key of yours',
    key: 'API key',
    /** Below each of them, before and after its maker, who is seen also where the line is cut. */
    sends: 'Sends',
    sent: 'your changes with nearby lines, new files, the last ten messages and your draft',
    off: 'Nobody',
    offDetail: 'Takes the button away from Source Control',
    /** Before the name of the program. */
    asking: 'Listing the models of',
    model: 'Which model?',
    effort: 'How much should it think?',
    usual: 'Default',
    usualModel: 'The model that the program uses by itself',
    usualEffort: 'As much as the model does by itself',
    /** Beside a family of models, and before its newest one where that is known. */
    newest: 'The newest one',
    now: 'now',
    /** Shows every model. */
    version: 'Specific Version…',
    other: 'Another Model…',
    otherEffort: 'Another Effort…',
    /** Before the reason why there is no list. */
    noList: 'The models could not be listed.',
    name: 'The exact name of the model',
    effortName:
      'The effort, by its exact name. Leave it empty for the default.',
  },
  key: {
    which: 'Which key?',
    useStored: 'Use the Stored Key',
    enterOther: 'Enter Another Key…',
    remove: 'Delete the Stored Key',
    /** After the name of the maker. */
    enter:
      'API key. It is kept in the secret storage of VS Code once it could list the models.',
    /** Before and after the name of the maker. */
    removed: [
      'The key was deleted from VS Code. It stays valid until you delete it at',
      'too.',
    ],
    notStored: 'The key was not stored.',
    storeFailed: 'VS Code could not store the key.',
    readFailed: 'VS Code could not read the stored key.',
    removeFailed: 'VS Code could not delete the key. It is still stored.',
  },
  /** After the name of the one who writes from now on. */
  writesNow:
    'writes your commit messages now. The button is at the head of Source Control.',
  chooseRepository: 'Write a message for which repository?',
  noRepository:
    'Source Control has no Git repository. Open a folder with one first.',
  noGit:
    'The Git extension of VS Code is turned off, and the message box is part of it. Turn it on first.',
  meanwhile:
    'The message is ready, but you changed the box meanwhile, so your text was left as it is.',
  outdated:
    'The message is ready, but what you will commit may have changed meanwhile, so it was not put into the box.',
  useIt: 'Use It',
  openSettings: 'Open Settings',
  chooseAgain: 'Choose Again…',
  failure: {
    noChanges: 'There is nothing to commit.',
    conflicts: 'Resolve the merge conflicts first. Nothing was sent.',
    git: 'git could not read the changes. Nothing was sent.',
    emptyAnswer:
      'The answer has no message in it. Try again, or choose another model.',
    longAnswer:
      'The answer is too long for a commit message. Try again, or choose another model.',
    /** These come after the name of the one who was asked. */
    otherProvider:
      'is set to ask another provider than its maker. Nothing was sent. Choose who writes again, or change its settings.',
    notFound:
      'was not found. Install its program, or set its path in the settings of Plumbline.',
    signedOut:
      'is not signed in. Run its program in a terminal, sign in there, and try again.',
    /** It is not said that nothing was sent, for these two can be known only afterwards. */
    usesKey:
      'would use an API key, which is paid for by use, so it was stopped. Sign in to its program with your subscription.',
    hasTools:
      'gave the model tools that a message does not need, so its answer was not used. Update its program, or choose the other one.',
    /** The words of the program or the server follow this one, the next, a refused effort and the last. */
    limited:
      'has reached a limit of your subscription. Try again later, or choose another model.',
    limitedKey:
      'has reached a limit of your account, or there is nothing left to pay with.',
    keyRefused: 'did not accept the key.',
    unknownModel: 'has no such model for your key. Choose another one.',
    refusedEffort:
      'does not take this effort for the model. Choose another one.',
    /** The code of the network follows in brackets. */
    unreachable:
      'could not be reached. Check your network and the proxy settings of VS Code.',
    noAnswer: 'did not answer in time. Try again.',
    failed: 'gave an error.',
  },
} as const;
