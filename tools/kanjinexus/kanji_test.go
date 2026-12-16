package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func mustTable(t *testing.T) *radicalTable {
	t.Helper()
	table, err := loadRadicals(radicalsJSON)
	if err != nil {
		t.Fatal(err)
	}
	return table
}

func TestRadicalTableIsValid(t *testing.T) {
	table := mustTable(t)
	if got := table.Radicals[84].Forms["氵"]; got != "さんずい" {
		t.Errorf("radical 85's 氵 = %q, want さんずい", got)
	}
	// Every stand-in and shape must land on something the table can name or that is a
	// plain component: at least the radical variants must be named somewhere.
	named := map[string]bool{}
	for _, r := range table.Radicals {
		named[r.Ch] = true
		for f := range r.Forms {
			named[f] = true
		}
	}
	for _, shape := range []string{"亻", "氵", "扌", "忄", "艹", "⻌", "⻏", "⻖", "刂", "犭", "礻", "衤", "罒", "灬", "耂", "飠", "爫"} {
		if !named[shape] {
			t.Errorf("%s has no name in radicals.json", shape)
		}
	}
}

func TestRadicalTableRejectsMistakes(t *testing.T) {
	for name, raw := range map[string]string{
		"unknown field":    `{"radicals": [], "standIns": {}, "shapes": {}, "extra": 1}`,
		"too few radicals": `{"radicals": [{"ch": "一", "ja": "いち", "en": "one"}], "standIns": {}, "shapes": {}}`,
	} {
		if _, err := loadRadicals([]byte(raw)); err == nil {
			t.Errorf("%s: no error", name)
		}
	}
	// A position the app doesn't know.
	table := mustTable(t)
	table.Radicals[0].Pos = map[string]string{"middle": "x"}
	raw, _ := jsonMarshal(table)
	if _, err := loadRadicals(raw); err == nil || !strings.Contains(err.Error(), "middle") {
		t.Errorf("unknown position: err = %v", err)
	}
	// A 漢字辞典オンライン page id that isn't one.
	table = mustTable(t)
	table.Radicals[84].Jitenon = "https://kanji.jitenon.jp/cat/bushu04007"
	raw, _ = jsonMarshal(table)
	if _, err := loadRadicals(raw); err == nil || !strings.Contains(err.Error(), "jitenon") {
		t.Errorf("bad jitenon id: err = %v", err)
	}
	// A stand-in's shape is one character.
	table = mustTable(t)
	c := table.Components["个"]
	if c.Shape != "𠆢" {
		t.Errorf("个 shape = %q, want 𠆢", c.Shape)
	}
	c.Shape = "𠆢人"
	table.Components["个"] = c
	raw, _ = jsonMarshal(table)
	if _, err := loadRadicals(raw); err == nil || !strings.Contains(err.Error(), "shape") {
		t.Errorf("two-character shape: err = %v", err)
	}
}

const vgFixture = `<?xml version="1.0" encoding="UTF-8"?>
<kanjivg xmlns:kvg='http://kanjivg.tagaini.net'>
<kanji id="kvg:kanji_06d77">
<g id="kvg:06d77" kvg:element="海">
	<g id="kvg:06d77-g1" kvg:element="氵" kvg:variant="true" kvg:original="水" kvg:position="left" kvg:radical="general"><path d=""/></g>
	<g id="kvg:06d77-g2" kvg:element="每" kvg:position="right"><path d=""/></g>
</g>
</kanji>
<kanji id="kvg:kanji_0601d">
<g id="kvg:0601d" kvg:element="思">
	<g id="kvg:0601d-g1" kvg:element="田" kvg:position="top" kvg:radical="nelson"><path d=""/></g>
	<g id="kvg:0601d-g2" kvg:element="心" kvg:position="bottom" kvg:radical="general"><path d=""/></g>
</g>
</kanji>
<kanji id="kvg:kanji_09053">
<g id="kvg:09053" kvg:element="道">
	<g id="kvg:09053-g1" kvg:element="首"><path d=""/></g>
	<g id="kvg:09053-g4" kvg:element="⻌" kvg:original="辶" kvg:position="nyo" kvg:radical="general"><path d=""/></g>
</g>
</kanji>
<kanji id="kvg:kanji_06c34">
<g id="kvg:06c34" kvg:element="水" kvg:radical="general"><path d=""/></g>
</kanji>
<kanji id="kvg:kanji_066f8">
<g id="kvg:066f8" kvg:element="書">
	<g id="kvg:066f8-g1" kvg:element="聿" kvg:position="top" kvg:radical="nelson"><path d=""/></g>
	<g id="kvg:066f8-g4" kvg:element="日" kvg:original="曰" kvg:position="bottom" kvg:radical="tradit"><path d=""/></g>
</g>
</kanji>
</kanjivg>`

func TestRadicalShapeFromKanjiVG(t *testing.T) {
	table := mustTable(t)
	path := filepath.Join(t.TempDir(), "kanjivg.xml")
	if err := os.WriteFile(path, []byte(vgFixture), 0o644); err != nil {
		t.Fatal(err)
	}
	vg, err := readKanjiVG(path)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		kanji      string
		r          int
		shape, pos string
	}{
		{"海", 85, "氵", "left"},
		{"思", 61, "心", "bottom"}, // KANJIDIC's radical (心), not Nelson's (田)
		{"道", 162, "⻌", "nyo"},   // matched through its alias 辶
		{"水", 85, "水", ""},       // the kanji is its own radical
		{"書", 73, "曰", "bottom"}, // 日 is only a glyph variant of 曰: shown as listed
	} {
		shape, pos, ok := table.radicalShape(c.r, c.kanji, vg[c.kanji])
		if !ok || shape != c.shape || pos != c.pos {
			t.Errorf("%s: got %q %q %v, want %q %q", c.kanji, shape, pos, ok, c.shape, c.pos)
		}
	}
	if _, _, ok := table.radicalShape(75, "海", vg["海"]); ok {
		t.Error("海 with radical 木: matched an element that isn't 木")
	}
}

func TestCanonicalShapes(t *testing.T) {
	table := mustTable(t)
	for in, want := range map[string]string{"汁": "氵", "化": "亻", "⺨": "犭", "辶": "⻌", "言": "言"} {
		if got := table.canonical(in); got != want {
			t.Errorf("canonical(%s) = %s, want %s", in, got, want)
		}
	}
}

func TestBuildRefusesTooLittleData(t *testing.T) {
	dir := t.TempDir()
	write := func(name, body string) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
		return p
	}
	kd := write("kanjidic.json", `{"version":"t","dictDate":"t","characters":[{"literal":"海","radicals":[{"type":"classical","value":85}],"misc":{"strokeCounts":[9]}}]}`)
	krad := write("krad.json", `{"kanji":{"海":["汁","母"]}}`)
	radk := write("radk.json", `{"radicals":{"汁":{"strokeCount":3},"母":{"strokeCount":5}}}`)
	vg := write("kanjivg.xml", vgFixture)
	err := kanjiBuild(kd, krad, radk, vg, filepath.Join(dir, "out"))
	if err == nil || !strings.Contains(err.Error(), "too little data") {
		t.Fatalf("err = %v, want too little data", err)
	}
}

func jsonMarshal(v any) ([]byte, error) { return json.Marshal(v) }

func TestReadKanjidicReadings(t *testing.T) {
	path := filepath.Join(t.TempDir(), "kanjidic.json")
	body := `{"version":"t","dictDate":"d","characters":[
	  {"literal":"語","radicals":[{"type":"classical","value":149}],"misc":{"strokeCounts":[14],"grade":2},
	   "readingMeaning":{"groups":[{"readings":[{"type":"pinyin","value":"yu3"},{"type":"ja_on","value":"ゴ"},{"type":"ja_kun","value":"かた.る"},{"type":"ja_kun","value":"かた.らう"},{"type":"ja_kun","value":"かた.る"}],
	     "meanings":[{"lang":"en","value":"word"},{"lang":"fr","value":"mot"}]}]}},
	  {"literal":"丶","radicals":[{"type":"classical","value":3}],"misc":{"strokeCounts":[1]}}]}`
	if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
		t.Fatal(err)
	}
	details, version, err := readKanjidic(path)
	if err != nil {
		t.Fatal(err)
	}
	if version != "t (d)" {
		t.Errorf("version = %q", version)
	}
	go_ := details["語"]
	if go_ == nil || !slices.Equal(go_.O, []string{"ゴ"}) || !slices.Equal(go_.K, []string{"かた.る", "かた.らう"}) || !slices.Equal(go_.M, []string{"word"}) {
		t.Fatalf("語 = %+v, want on ゴ, kun かた.る かた.らう (once each), meaning word", go_)
	}
	raw, _ := json.Marshal(details["丶"])
	if string(raw) != `{"r":3,"s":1}` {
		t.Errorf("丶 = %s: a kanji without readings writes no o or k", raw)
	}
	raw, _ = json.Marshal(go_)
	if !strings.Contains(string(raw), `"o":["ゴ"],"k":["かた.る","かた.らう"]`) {
		t.Errorf("語 = %s, want o and k", raw)
	}
}
