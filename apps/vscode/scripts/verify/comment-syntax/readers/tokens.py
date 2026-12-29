"""Started by verifyCommentSyntax.ts. It reads names of files from its input, one a line, and prints for each where its
tokens and its comments are, in bytes, as the tokenizer of Python finds them."""

import io
import json
import sys
import tokenize

SILENT = {tokenize.NL, tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT, tokenize.ENDMARKER, tokenize.ENCODING}


def read(name):
    with open(name, "rb") as file:
        content = file.read()
    found = {"tokens": [], "comments": [], "failed": False}
    try:
        # A byte order mark is no token.
        text = content.decode("utf-8-sig")
        lines = text.split("\n")
        starts = [len(content) - len(text.encode())]
        for line in lines:
            starts.append(starts[-1] + len(line.encode()) + 1)

        def place(at):
            row, column = at
            return starts[row - 1] + len(lines[row - 1][:column].encode())

        begun = []
        for token in tokenize.generate_tokens(io.StringIO(text, newline="").readline):
            kind = tokenize.tok_name[token.type]
            if kind in ("FSTRING_START", "TSTRING_START"):
                begun.append(place(token.start))
            elif kind in ("FSTRING_END", "TSTRING_END"):
                start = begun.pop()
                if not begun:
                    found["tokens"].append([start, place(token.end)])
            elif token.type == tokenize.COMMENT:
                found["comments"].append([place(token.start), place(token.end)])
            elif token.type not in SILENT and not begun:
                found["tokens"].append([place(token.start), place(token.end)])
    except (UnicodeDecodeError, tokenize.TokenError, SyntaxError):
        found["failed"] = True
    return found


for name in sys.stdin.read().splitlines():
    print(json.dumps(read(name)))
