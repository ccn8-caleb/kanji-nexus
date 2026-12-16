package main

// Kanji breakdown data (部首 and components) for the web app, built at deploy time.
//
//	kanjinexus kanji build <kanjidic2-en.json> <kradfile.json> <radkfile.json> <kanjivg.xml> <out-dir>
//
// Sources (all downloaded by CI, none committed):
//   - KANJIDIC2 (jmdict-simplified JSON, English): classical radical number (部首), stroke
//     count, grade, frequency, English meanings, and the on and kun readings.
//   - KRADFILE / RADKFILE (jmdict-simplified JSON): every component of a kanji, and each
//     component's stroke count.
//   - KanjiVG (kanjivg-YYYYMMDD.xml): which element of a kanji is its radical, in the
//     shape it takes there (氵, not 水) and where it sits (left, top, nyo…), so the app
//     can name it (さんずい, ごんべん vs げん).
//
// KANJIDIC2, KRADFILE and RADKFILE are property of the Electronic Dictionary Research and
// Development Group, used under its licence (CC BY-SA 4.0). KanjiVG is © Ulrich Apel,
// CC BY-SA 3.0.
//
// Output (<out-dir>, served as site/kanji/):
//
//	parts.json        { "語": "口五言", … }  components of every kanji, fewest strokes first
//	components.json   { "氵": [3], "五": [4, "five"], … }  stroke count and, for a component
//	                  that is itself a kanji and has no radical name in the app, its meaning
//	<hex>.json        details per block of 256 code points (語 U+8A9E → 8a.json):
//	                  { "語": { "r": 149, "f": "言", "p": "left", "s": 14, "g": 2, "q": 301,
//	                            "m": ["word", "speech", "language"],
//	                            "o": ["ゴ"], "k": ["かた.る", "かた.らう"] } }
//	                  r = classical radical (1–214), f/p = the radical's shape and position
//	                  in this kanji (KanjiVG; absent when unknown; p "" = the whole kanji),
//	                  s = strokes, g = grade, q = frequency rank, m = meanings,
//	                  o = on readings (katakana), k = kun readings (hiragana, "." before the
//	                  okurigana, "-" for a prefix or suffix form), as KANJIDIC2 lists them
//	meta.json         sources and counts, and files: the detail files written ("4e.json", …)
//
//	radicals.json     the 部首 table (tools/kanjinexus/radicals.json), for the app's names
//
// Shapes are written in one canonical form, the one radicals.json names: KRADFILE's
// stand-ins (汁 for 氵, 化 for 亻…) and KanjiVG's radical-supplement code points
// (⺨ for 犭…) are mapped to it by canonical().

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strings"
	"unicode/utf8"
)

const maxKanjiMeanings = 4

// radicals.json is the one hand-edited 部首 table: the build checks it, uses its shapes
// and stand-ins, and copies it to <out-dir>/radicals.json for the app's names.
//
//go:embed radicals.json
var radicalsJSON []byte

type radicalEntry struct {
	Ch    string            `json:"ch"`
	Alt   string            `json:"alt,omitempty"`
	Ja    string            `json:"ja"`
	En    string            `json:"en"`
	Forms map[string]string `json:"forms,omitempty"`
	Pos   map[string]string `json:"pos,omitempty"`
	// Its page on 漢字辞典オンライン: https://kanji.jitenon.jp/cat/<Jitenon>.
	Jitenon string `json:"jitenon"`
}

var jitenonID = regexp.MustCompile(`^bushu\d{5}$`)

type radicalTable struct {
	Comment  string            `json:"_comment"`
	Radicals []radicalEntry    `json:"radicals"`
	StandIns map[string]string `json:"standIns"`
	Shapes   map[string]string `json:"shapes"`
	// Names for KRADFILE components that are neither a radical nor named by their own
	// meaning (个 stands for ひとやね, not "individual"). Shape is the character the
	// stand-in means (𠆢 for 个), which the app looks up instead of the stand-in.
	Components map[string]struct {
		Ja    string `json:"ja"`
		En    string `json:"en"`
		Shape string `json:"shape,omitempty"`
	} `json:"components"`
	// How to draw a shape whose own code point many fonts lack (CJK Radicals Supplement).
	Display map[string]string `json:"display"`
}

var positions = []string{"left", "right", "top", "bottom", "tare", "nyo", "kamae"}

// loadRadicals decodes the table strictly and checks it, so a typo fails the build.
func loadRadicals(raw []byte) (*radicalTable, error) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	var t radicalTable
	if err := dec.Decode(&t); err != nil {
		return nil, fmt.Errorf("radicals.json: %w", err)
	}
	if len(t.Radicals) != 214 {
		return nil, fmt.Errorf("radicals.json: %d radicals, want 214", len(t.Radicals))
	}
	for i, r := range t.Radicals {
		if utf8.RuneCountInString(r.Ch) != 1 || r.Ja == "" || r.En == "" {
			return nil, fmt.Errorf("radicals.json: radical %d needs one-character ch, ja and en", i+1)
		}
		if !jitenonID.MatchString(r.Jitenon) {
			return nil, fmt.Errorf("radicals.json: radical %d: jitenon %q is not a bushuNNNNN page id", i+1, r.Jitenon)
		}
		for p := range r.Pos {
			if !slices.Contains(positions, p) {
				return nil, fmt.Errorf("radicals.json: radical %d: unknown position %q", i+1, p)
			}
		}
	}
	for shape, glyph := range t.Display {
		if utf8.RuneCountInString(glyph) != 1 {
			return nil, fmt.Errorf("radicals.json: display %s needs one character, got %q", shape, glyph)
		}
	}
	for c, n := range t.Components {
		if n.Ja == "" || n.En == "" {
			return nil, fmt.Errorf("radicals.json: component %s needs ja and en", c)
		}
		if n.Shape != "" && utf8.RuneCountInString(n.Shape) != 1 {
			return nil, fmt.Errorf("radicals.json: component %s shape needs one character, got %q", c, n.Shape)
		}
	}
	return &t, nil
}

// canonical maps KRADFILE stand-ins and KanjiVG's radical-supplement code points to the
// shapes the app shows.
func (t *radicalTable) canonical(s string) string {
	if c, ok := t.StandIns[s]; ok {
		return c
	}
	if c, ok := t.Shapes[s]; ok {
		return c
	}
	return s
}

// spellings: every way radical n can be written (usual form, alternatives, variant shapes).
func (t *radicalTable) spellings(n int) []string {
	r := t.Radicals[n-1]
	out := append([]string{r.Ch}, strings.Split(r.Alt, "")...)
	for f := range r.Forms {
		out = append(out, f)
	}
	return out
}

// ---- KANJIDIC2 ----

type kdChar struct {
	Literal  string `json:"literal"`
	Radicals []struct {
		Type  string `json:"type"`
		Value int    `json:"value"`
	} `json:"radicals"`
	Misc struct {
		Grade        *int  `json:"grade"`
		StrokeCounts []int `json:"strokeCounts"`
		Frequency    *int  `json:"frequency"`
	} `json:"misc"`
	ReadingMeaning *struct {
		Groups []struct {
			Readings []struct {
				Type  string `json:"type"`
				Value string `json:"value"`
			} `json:"readings"`
			Meanings []struct {
				Lang  string `json:"lang"`
				Value string `json:"value"`
			} `json:"meanings"`
		} `json:"groups"`
	} `json:"readingMeaning"`
}

type kanjiDetail struct {
	R int      `json:"r"`
	F *string  `json:"f,omitempty"`
	P *string  `json:"p,omitempty"`
	S int      `json:"s,omitempty"`
	G int      `json:"g,omitempty"`
	Q int      `json:"q,omitempty"`
	M []string `json:"m,omitempty"`
	O []string `json:"o,omitempty"`
	K []string `json:"k,omitempty"`
}

func readKanjidic(path string) (map[string]*kanjiDetail, string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, "", err
	}
	var doc struct {
		Version    string   `json:"version"`
		DictDate   string   `json:"dictDate"`
		Characters []kdChar `json:"characters"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, "", fmt.Errorf("%s: %w", path, err)
	}
	out := map[string]*kanjiDetail{}
	for _, c := range doc.Characters {
		d := &kanjiDetail{}
		for _, r := range c.Radicals {
			if r.Type == "classical" {
				d.R = r.Value
			}
		}
		if d.R < 1 || d.R > 214 {
			continue
		}
		if len(c.Misc.StrokeCounts) > 0 {
			d.S = c.Misc.StrokeCounts[0]
		}
		if c.Misc.Grade != nil {
			d.G = *c.Misc.Grade
		}
		if c.Misc.Frequency != nil {
			d.Q = *c.Misc.Frequency
		}
		if c.ReadingMeaning != nil {
			for _, g := range c.ReadingMeaning.Groups {
				for _, r := range g.Readings {
					switch {
					case r.Type == "ja_on" && !slices.Contains(d.O, r.Value):
						d.O = append(d.O, r.Value)
					case r.Type == "ja_kun" && !slices.Contains(d.K, r.Value):
						d.K = append(d.K, r.Value)
					}
				}
				for _, m := range g.Meanings {
					if (m.Lang == "" || m.Lang == "en") && len(d.M) < maxKanjiMeanings {
						d.M = append(d.M, m.Value)
					}
				}
			}
		}
		out[c.Literal] = d
	}
	return out, doc.Version + " (" + doc.DictDate + ")", nil
}

// ---- KRADFILE / RADKFILE ----

func readKradfile(path string) (map[string][]string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var doc struct {
		Kanji map[string][]string `json:"kanji"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return doc.Kanji, nil
}

func readRadkfile(path string) (map[string]int, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var doc struct {
		Radicals map[string]struct {
			StrokeCount int `json:"strokeCount"`
		} `json:"radicals"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	out := map[string]int{}
	for c, r := range doc.Radicals {
		out[c] = r.StrokeCount
	}
	return out, nil
}

// ---- KanjiVG ----

// vgRadical is an element KanjiVG marks as a radical of a kanji.
type vgRadical struct {
	element, original, position, kind string // kind: general, tradit, nelson, jis
}

const kvgNS = "http://kanjivg.tagaini.net"

// readKanjiVG returns the radical-marked elements of every kanji, in document order.
func readKanjiVG(path string) (map[string][]vgRadical, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	dec := xml.NewDecoder(f)
	dec.Strict = false
	out := map[string][]vgRadical{}
	var kanji string
	var positions []string // position of each open <g>, inherited when absent
	for {
		tok, err := dec.Token()
		if err == io.EOF {
			return out, nil
		}
		if err != nil {
			return nil, fmt.Errorf("%s: %w", path, err)
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "kanji":
				kanji, positions = "", nil
			case "g":
				attr := func(name string) string {
					for _, a := range t.Attr {
						if a.Name.Local == name && (a.Name.Space == kvgNS || a.Name.Space == "kvg") {
							return a.Value
						}
					}
					return ""
				}
				pos := normalizePosition(attr("position"))
				if pos == "" && len(positions) > 1 {
					pos = positions[len(positions)-1] // a part of a left/right/… element
				}
				if len(positions) == 0 {
					kanji = attr("element") // the outermost <g> is the kanji itself
				}
				positions = append(positions, pos)
				if kind := attr("radical"); kind != "" && kanji != "" {
					out[kanji] = append(out[kanji], vgRadical{attr("element"), attr("original"), pos, kind})
				}
			}
		case xml.EndElement:
			if t.Name.Local == "g" && len(positions) > 0 {
				positions = positions[:len(positions)-1]
			}
		}
	}
}

// normalizePosition keeps the positions the app names; "tarec" etc. (the second part of
// a split element) count as the element's own position.
func normalizePosition(p string) string {
	p = strings.TrimSuffix(p, "c")
	switch p {
	case "left", "right", "top", "bottom", "tare", "nyo", "kamae":
		return p
	}
	return ""
}

var kindRank = map[string]int{"general": 0, "tradit": 1, "nelson": 2, "jis": 3}

// radicalShape picks, among KanjiVG's radical-marked elements of a kanji, the one that is
// KANJIDIC2's classical radical r, and returns its canonical shape and position.
func (t *radicalTable) radicalShape(r int, kanji string, cands []vgRadical) (shape, pos string, ok bool) {
	names := t.spellings(r)
	is := func(s string) bool {
		return s != "" && (slices.Contains(names, s) || slices.Contains(names, t.canonical(s)))
	}
	best := -1
	for i, c := range cands {
		if !is(c.element) && !is(c.original) {
			continue
		}
		if best < 0 || kindRank[c.kind] < kindRank[cands[best].kind] {
			best = i
		}
	}
	if best < 0 {
		return "", "", false
	}
	c := cands[best]
	shape = t.canonical(c.element)
	if _, named := t.Radicals[r-1].Forms[shape]; !named {
		// The usual shape, or a glyph variant the table doesn't name (日 for 曰 in 書):
		// show the radical as it is listed.
		shape = t.Radicals[r-1].Ch
	}
	if c.element == kanji {
		return shape, "", true // the kanji is the radical (水, 黒)
	}
	return shape, c.position, true
}

// ---- build ----

// Floors for the sources: well below today's counts (10k kanji, 12k decompositions, 6.7k
// KanjiVG kanji, and nearly every kanji has a reading), so a truncated or reshaped download fails
// the build instead of shipping an empty breakdown.
const (
	minKanji  = 6000
	minParts  = 6000
	minShaped = 4000
	minRead   = 5000
)

func kanjiBuild(kanjidicPath, kradPath, radkPath, kanjivgPath, outDir string) error {
	table, err := loadRadicals(radicalsJSON)
	if err != nil {
		return err
	}
	details, version, err := readKanjidic(kanjidicPath)
	if err != nil {
		return err
	}
	krad, err := readKradfile(kradPath)
	if err != nil {
		return err
	}
	strokes, err := readRadkfile(radkPath)
	if err != nil {
		return err
	}
	vg, err := readKanjiVG(kanjivgPath)
	if err != nil {
		return err
	}

	// Radical shape and position from KanjiVG.
	shaped := 0
	for ch, d := range details {
		if shape, pos, ok := table.radicalShape(d.R, ch, vg[ch]); ok {
			d.F, d.P = &shape, &pos
			shaped++
		}
	}

	// Components, canonical shapes, fewest strokes first (ties in code point order).
	parts := map[string]string{}
	used := map[string]int{} // canonical shape -> strokes
	for ch, comps := range krad {
		seen := map[string]bool{}
		list := []string{}
		for _, c := range comps {
			s := table.canonical(c)
			if s == ch || seen[s] {
				continue
			}
			seen[s] = true
			list = append(list, s)
			used[s] = strokes[c]
		}
		sort.SliceStable(list, func(i, j int) bool {
			if used[list[i]] != used[list[j]] {
				return used[list[i]] < used[list[j]]
			}
			return list[i] < list[j]
		})
		if len(list) > 0 {
			parts[ch] = strings.Join(list, "")
		}
	}

	// Components: strokes, and the meaning of those that are kanji themselves. The app
	// prefers its own radical names; this covers the rest (五 "five", 元 "beginning").
	components := map[string][]any{}
	for s, n := range used {
		entry := []any{n}
		if d := details[s]; d != nil && len(d.M) > 0 {
			entry = append(entry, d.M[0])
		}
		components[s] = entry
	}

	read := 0
	for _, d := range details {
		if len(d.O) > 0 || len(d.K) > 0 {
			read++
		}
	}
	if len(details) < minKanji || len(parts) < minParts || shaped < minShaped || read < minRead {
		return fmt.Errorf("kanji build: too little data (%d kanji, %d with components, %d with radical shape, %d with readings; want at least %d, %d, %d, %d): check the downloads",
			len(details), len(parts), shaped, read, minKanji, minParts, minShaped, minRead)
	}
	for s, n := range used {
		if n == 0 {
			return fmt.Errorf("kanji build: component %q has no stroke count in RADKFILE", s)
		}
	}

	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return err
	}
	if err := writeJSON(filepath.Join(outDir, "radicals.json"), table); err != nil {
		return err
	}
	shards := map[string]map[string]*kanjiDetail{}
	for ch, d := range details {
		name := fmt.Sprintf("%x.json", []rune(ch)[0]>>8)
		if shards[name] == nil {
			shards[name] = map[string]*kanjiDetail{}
		}
		shards[name][ch] = d
	}
	for name, shard := range shards {
		if err := writeJSON(filepath.Join(outDir, name), shard); err != nil {
			return err
		}
	}
	if err := writeJSON(filepath.Join(outDir, "parts.json"), parts); err != nil {
		return err
	}
	if err := writeJSON(filepath.Join(outDir, "components.json"), components); err != nil {
		return err
	}
	files := make([]string, 0, len(shards))
	for name := range shards {
		files = append(files, name)
	}
	sort.Strings(files)
	meta := map[string]any{
		"source":     "KANJIDIC2 " + version + ", KRADFILE/RADKFILE (jmdict-simplified), KanjiVG",
		"kanji":      len(details),
		"shaped":     shaped,
		"readings":   read,
		"parts":      len(parts),
		"components": len(components),
		"shards":     len(shards),
		// The detail files, so the app never asks for one that doesn't exist (々 is
		// written with kanji but has no entry, nor does anything else in its block).
		"files":   files,
		"license": "KANJIDIC2, KRADFILE, RADKFILE © EDRDG, CC BY-SA 4.0 — https://www.edrdg.org/edrdg/licence.html; KanjiVG © Ulrich Apel, CC BY-SA 3.0",
	}
	if err := writeJSON(filepath.Join(outDir, "meta.json"), meta); err != nil {
		return err
	}
	fmt.Printf("kanji: %d kanji (%d with radical shape, %d with readings) · %d with components (%d distinct) · %d shards\n",
		len(details), shaped, read, len(parts), len(components), len(shards))
	return nil
}
