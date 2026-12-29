const WORDS: Readonly<Record<string, string>> = {
  '**/': '(?:.*/)?',
  '**': '.*',
  '*': '[^/]*',
};

/** Tells whether one of some rules matches a path, as git would for the few forms that the filters here have. */
export const isExcluded = (path: string, rules: readonly string[]): boolean =>
  rules.some((rule) => {
    const pattern = rule.replace(
      /\*\*\/|\*\*|\*|[.]/g,
      (word) => WORDS[word] ?? '\\.',
    );
    return new RegExp(`^${pattern}$`).test(path);
  });
