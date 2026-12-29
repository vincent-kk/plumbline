/** Any tool that is told to pass over something. */
const PASSED_OVER = /-(ignore|disable|enable|expect)\b/;

/**
 * What tells a program something in any language that is known only by how its comments are written. What a language has
 * of its own is in the setting.
 */
export const KEPT_ANYWHERE: readonly RegExp[] = [
  PASSED_OVER,
  /\bnoinspection\b/,
  // Compilers of C and linters read it.
  /\bfalls?[ \t-]*thr(ough|u)\b/i,
  /@(deprecated|internal)\b/,
  /\bSPDX-/,
  // Linters and hosts leave such a file out.
  /<auto-?generated/i,
  /\bDO NOT EDIT\b/,
  /@generated\b/,
];

/**
 * What a comment holds that tells a program something, so that a change of it is no change of words alone. Each is
 * looked for anywhere in a comment: one that is only named in a sentence is then shown as it is, which does no harm.
 */
export const DIRECTIVES: readonly RegExp[] = [
  PASSED_OVER,
  // Linters and formatters.
  /\b(eslint|oxlint|tslint|stylelint|jshint|jslint)\b/,
  /^\/\*\s*(globals?|exported)\s/,
  /\bfalls?\s?through\b/i,
  /\bno default\b/i,
  /@(no)?(format|prettier)\b/,
  /\bnoinspection\b/,
  // Types, and code that a tool takes out of a comment.
  /^\/\*\s*:/,
  /\bflow-include\b/,
  /@deno-types/,
  /@cc_on\b/,
  /^\/[/*]\s*#(if(n?def)?|el(se|if)|endif)\b/,
  /@ts-/i,
  /^\/\/\/\s*</,
  /@jsx/i,
  /@(no)?flow\b/,
  // What others may use: a tool strikes it through, or leaves it out of the types.
  /@(deprecated|internal|public|beta|alpha)\b/,
  // Tests and their coverage.
  /@(vitest|jest)-/,
  /\b(istanbul|c8|v8)\s+ignore\b/,
  /\bnode:coverage\b/,
  /\bStryker\s+(disable|restore)\b/,
  // Bundlers.
  /\b(webpack|turbopack|rspack)[A-Z]/,
  /@refresh\s+reset\b/,
  /@vite-ignore\b/,
  /[#@]__[A-Z_]+__/,
  /\bsource(Mapping)?URL=/,
  // Licences, which bundlers keep.
  /@(license|preserve|copyright)\b/,
  /^\/(\/|\*\*?)!/,
];
