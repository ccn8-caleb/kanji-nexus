package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The starter sample in site/data is in canonical form: reading it and writing it back
// changes nothing (the app's serializer must produce the same bytes; tests/data.test.mjs
// checks that side).
func TestSampleDataRoundTrips(t *testing.T) {
	src := filepath.Join("..", "..", "site", "data")
	d, err := readDir(src)
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	for _, name := range sections {
		raw, err := os.ReadFile(filepath.Join(src, name+".json"))
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, name+".json"), raw, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	changed, err := writeDir(d, dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(changed) != 0 {
		t.Fatalf("writing the sample back changed %v", changed)
	}
	if issues := lint(d, src); len(issues) != 0 {
		t.Fatalf("the sample should lint clean, got %v", issues)
	}
}

func TestReadDirReportsTheBadFile(t *testing.T) {
	dir := t.TempDir()
	for _, name := range sections {
		body := "{}"
		if name == "links" {
			body = "[]"
		}
		if name == "words" {
			body = "{not json"
		}
		if err := os.WriteFile(filepath.Join(dir, name+".json"), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	_, err := readDir(dir)
	if err == nil || !strings.Contains(err.Error(), "words.json") {
		t.Fatalf("want an error naming words.json, got %v", err)
	}
	if _, err := readDir(t.TempDir()); err == nil {
		t.Fatal("want an error for a missing file")
	}
}

func TestNormalizeLinksOrdersAndDedupes(t *testing.T) {
	d := emptyDoc()
	d.Links = [][]string{{"学生", "学校", "antonym"}, {"学校", "学生"}, {"x"}, {"本", "猫", "bogus"}}
	if n := d.normalizeLinks(); n != 1 {
		t.Fatalf("want 1 duplicate dropped, got %d", n)
	}
	want := [][]string{{"学校", "学生", "antonym"}, {"本", "猫", "related"}}
	if len(d.Links) != len(want) {
		t.Fatalf("got %v", d.Links)
	}
	for i := range want {
		if strings.Join(d.Links[i], ",") != strings.Join(want[i], ",") {
			t.Fatalf("link %d: got %v, want %v", i, d.Links[i], want[i])
		}
	}
}

func TestLintFindsProblems(t *testing.T) {
	d := emptyDoc()
	d.Kanji["学"] = Kanji{On: []string{"がく"}, Kun: []string{"マナ.ブ"}}
	d.Kanji["猫"] = Kanji{}
	d.Kanji["学校"] = Kanji{}
	d.Words["学校"] = Word{Reading: "ガッコウ", Tags: []string{"bogus"}, Examples: []Example{{Ja: " "}}}
	d.Words["学生"] = Word{}
	d.Links = [][]string{{"学校", "学生", "related"}, {"学校"}, {"学校", "幽霊", "related"}}
	issues := lint(d, t.TempDir())
	var text []string
	for _, is := range issues {
		text = append(text, is.level+" "+is.file+" "+is.msg)
	}
	all := strings.Join(text, "\n")
	for _, want := range []string{
		"error words.json 学校: unknown tag \"bogus\"",
		"error words.json 学校: example 1 has no Japanese text",
		"warn kanji.json",
		"on'yomi \"がく\" is not katakana",
		"kun'yomi \"マナ.ブ\" is not hiragana",
		"学校: reading \"ガッコウ\" is not all hiragana",
		"学生: missing reading",
		"kanji 校 is not in kanji.json",
		"猫: no words use this kanji",
		"\"学校\": key should be a single character",
	} {
		if !strings.Contains(all, want) {
			t.Errorf("missing %q in:\n%s", want, all)
		}
	}
	if issues[0].level != "error" {
		t.Errorf("errors should come first, got %v", issues[0])
	}
}

func TestPruneDropsDanglingLinksAndLayout(t *testing.T) {
	d := emptyDoc()
	d.Words["学校"] = Word{Reading: "がっこう"}
	d.Words["学生"] = Word{Reading: "がくせい"}
	d.Links = [][]string{{"学校", "学生", "related"}, {"学校", "幽霊", "related"}, {"学校", "学校", "related"}}
	d.Layout.Kanji["猫"] = []float64{1, 2}
	d.Layout.Words["幽霊"] = []float64{3, 4}
	notes := prune(d)
	if len(d.Links) != 1 || len(notes) != 4 {
		t.Fatalf("links %v, notes %v", d.Links, notes)
	}
	if len(d.Layout.Kanji)+len(d.Layout.Words) != 0 {
		t.Fatalf("stale layout kept: %v", d.Layout)
	}
}

func TestExtractKanjiAndLabel(t *testing.T) {
	if got := strings.Join(extractKanji("人々と人生"), ""); got != "人生" {
		t.Fatalf("got %q", got)
	}
	if labelOf("生#せい") != "生" || labelOf("生") != "生" {
		t.Fatal("labelOf")
	}
}
