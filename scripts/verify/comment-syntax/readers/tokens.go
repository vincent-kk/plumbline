// Started by verifyCommentSyntax.ts with `go run`. It reads names of files from its input, one a line, and prints for each
// where its tokens and its comments are, in bytes, as the scanner of Go finds them.
package main

import (
	"bufio"
	"encoding/json"
	"go/scanner"
	"go/token"
	"os"
)

type found struct {
	Tokens   [][2]int `json:"tokens"`
	Comments [][2]int `json:"comments"`
	Failed   bool     `json:"failed"`
}

func read(name string) found {
	one := found{Tokens: [][2]int{}, Comments: [][2]int{}}
	text, err := os.ReadFile(name)
	if err != nil {
		one.Failed = true
		return one
	}
	files := token.NewFileSet()
	file := files.AddFile(name, files.Base(), len(text))
	var scan scanner.Scanner
	scan.Init(file, text, func(token.Position, string) { one.Failed = true }, scanner.ScanComments)
	for {
		at, kind, literal := scan.Scan()
		start := file.Offset(at)
		switch {
		case kind == token.EOF:
			return one
		case kind == token.COMMENT:
			one.Comments = append(one.Comments, [2]int{start, start + len(literal)})
		case kind == token.SEMICOLON && literal != ";":
			// The scanner puts it at the end of a line.
		case literal == "" || kind == token.SEMICOLON:
			one.Tokens = append(one.Tokens, [2]int{start, start + len(kind.String())})
		default:
			one.Tokens = append(one.Tokens, [2]int{start, start + len(literal)})
		}
	}
}

func main() {
	names := bufio.NewScanner(os.Stdin)
	out := json.NewEncoder(os.Stdout)
	for names.Scan() {
		if err := out.Encode(read(names.Text())); err != nil {
			panic(err)
		}
	}
}
