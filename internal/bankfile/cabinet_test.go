package bankfile

import (
	"testing"

	"github.com/Dava96/bir-200-core/cabinet"
)

func TestReadCabPreservesLinkedChannelSettings(t *testing.T) {
	s, _ := testSession(t)
	patch, err := s.file.Patch(1)
	if err != nil {
		t.Fatal(err)
	}
	block := patch.Cabinet()
	block.SetLinked(true)
	if err := block.SetSelection(cabinet.B, cabinet.LastFactory); err != nil {
		t.Fatal(err)
	}
	got, err := readCab(block)
	if err != nil {
		t.Fatal(err)
	}
	if !got.Linked || got.A.Selection != cabinet.Thru || got.B.Selection != cabinet.LastFactory {
		t.Fatalf("unexpected linked cabinet settings: %+v", got)
	}
	block.SetLinked(false)
	got, err = readCab(block)
	if err != nil {
		t.Fatal(err)
	}
	if got.Linked || got.B.Selection != cabinet.LastFactory {
		t.Fatalf("unexpected unlinked cabinet settings: %+v", got)
	}
}
