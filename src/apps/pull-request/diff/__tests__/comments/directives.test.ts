// filid:contract AC-pr-diff-directives
import { describe, expect, it } from 'vitest';
import { isDirective } from '../../lib/comments/compiler/isDirective';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import { comparisonOf } from '../helpers/comparisonOf';

const isDimmed = (base: string, head: string) => {
  const verdict = judgeChanges(comparisonOf('a.ts', base, head));
  return verdict.kind === 'judged' && verdict.isCommentsOnly;
};

describe('a comment that tells a program something', () => {
  it('is known by its words', () => {
    const all = [
      '// eslint-disable-next-line no-console',
      '/* eslint semi: 2 */',
      '/* oxlint-disable max-lines */',
      '// tslint:disable',
      '/* stylelint-disable */',
      '// biome-ignore lint: x',
      '// deno-lint-ignore no-explicit-any',
      '// prettier-ignore',
      '/* global $ */',
      '/* globals $, x */',
      '/* exported f */',
      '// @ts-expect-error',
      '// @ts-nocheck',
      '/// <reference types="node" />',
      '/** @jsx h */',
      '/** @jsxImportSource preact */',
      '// @flow',
      '// @noflow',
      '// @vitest-environment node',
      '/** @jest-environment jsdom */',
      '/* istanbul ignore next */',
      '/* c8 ignore start */',
      '/* v8 ignore next 3 */',
      '/* webpackChunkName: "a" */',
      '/* turbopackOptional: true */',
      '/* @vite-ignore */',
      '/* #__PURE__ */',
      '/* @__PURE__ */',
      '/* @__NO_SIDE_EFFECTS__ */',
      '//# sourceMappingURL=a.js.map',
      '//# sourceURL=a.js',
      '/** @license MIT */',
      '/** @preserve */',
      '/*! a */',
      '/** @deprecated Use b. */',
      '/** @internal */',
      '/*:: type A = B; */',
      '/*: A */',
      '/* :: type A = B; */',
      '/*:: flow-include type A = B; */',
      '// @TS-NoCheck',
      '/** @JSXImportSource preact */',
      '/* rspackPrefetch: true */',
      '// @deno-types="a.d.ts"',
      '/*@cc_on @*/',
      '// #ifdef DEBUG',
      '// #if DEBUG',
      '/* #endif */',
      '// falls through',
      '// Fallthrough',
      '// no default',
      '/** @format */',
      '/** @prettier */',
      '// dprint-ignore',
      '// noinspection JSUnused',
      '/* turbopackIgnore: true */',
      '// @refresh reset',
      '/* node:coverage ignore next */',
      '// deno-coverage-ignore',
      '// Stryker disable all',
      '// Stryker restore all',
      '//! a',
      '/**! a */',
      '// @copyright A',
      '/** @public */',
      '/** @beta */',
      '/** @alpha */',
      '// other-tool-ignore',
      '// other-tool-expect a',
    ];
    expect(all.filter((one) => !isDirective(one))).toEqual([]);
  });

  it('is not every comment', () => {
    const none = [
      '// the global state',
      '/* A linter would say so. */',
      '/** @param a - The flow of it. */',
      '// ignore the rest',
      '// as webpack does, and rspack',
      '/* A webpack-like loader. */',
      '//// <',
      '// !important',
      '// if it is public, ignore it',
      '// the default is no',
      '// # if',
      '// an internal and deprecated one',
    ];
    expect(none.filter(isDirective)).toEqual([]);
  });

  it.each([
    ['is more', 'f();', '// @ts-expect-error\nf();'],
    ['is less', '// @ts-expect-error\nf();', 'f();'],
    [
      'has other words',
      '// eslint-disable-next-line a\nf();',
      '// eslint-disable-next-line b\nf();',
    ],
    ['became one', '// a\nf();', '// @ts-ignore\nf();'],
    [
      'has a line in many',
      '/*\n * @license\n * a\n */\nf();',
      '/*\n * @license\n * b\n */\nf();',
    ],
    [
      'stands apart from its line',
      '// eslint-disable-next-line a\nf();',
      '// eslint-disable-next-line a\n// b\nf();',
    ],
    [
      'is not the first any more',
      '/** @jest-environment node */\nf();',
      '// a\n/** @jest-environment node */\nf();',
    ],
  ])('is shown when it %s', (_, base, head) => {
    expect(isDimmed(base, head)).toBe(false);
  });

  it('leaves the changes further away alone', () => {
    const start = '// eslint-disable-next-line a\nf();\n';
    expect(isDimmed(`${start}// a\n`, `${start}// b\n`)).toBe(true);
  });
});
