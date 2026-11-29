package responsepreview

import (
	"fmt"

	"github.com/Dava96/bir-200-core/cabinet"
	"github.com/Dava96/bir-200-core/response"
	"github.com/Dava96/bir-200-core/response/estimate"
	"github.com/Dava96/bir-200/internal/bankfile"
)

type Service struct{}

type Point struct {
	Hz float64  `json:"hz"`
	DB *float64 `json:"db"`
}

type Trace struct {
	Points []Point `json:"points"`
	Note   string  `json:"note"`
}

type Preview struct {
	Amp   Trace `json:"amp"`
	CabA  Trace `json:"cabA"`
	CabB  Trace `json:"cabB"`
	PathA Trace `json:"pathA"`
	PathB Trace `json:"pathB"`
}

func (s *Service) Estimate(amp *bankfile.AmpSettings, cab *bankfile.CabSettings) (Preview, error) {
	ampBlock, err := amp.Block()
	if err != nil {
		return Preview{}, fmt.Errorf("amp draft: %w", err)
	}
	cabBlock, err := cab.Block()
	if err != nil {
		return Preview{}, fmt.Errorf("cabinet draft: %w", err)
	}
	result, err := estimate.Patch(ampBlock, cabBlock)
	if err != nil {
		return Preview{}, err
	}

	cabANote, cabBNote := "Cabinet response unavailable", "Cabinet response unavailable"
	if cab != nil {
		cabANote = cabinetNote(cab.A.Selection)
		cabBNote = cabinetNote(cab.B.Selection)
	}
	return Preview{
		Amp:   traceFrom(result.Amp, "Amp response unavailable"),
		CabA:  traceFrom(result.CabA, cabANote),
		CabB:  traceFrom(result.CabB, cabBNote),
		PathA: traceFrom(result.PathA, "Path A response unavailable"),
		PathB: traceFrom(result.PathB, "Path B response unavailable"),
	}, nil
}

func cabinetNote(selection cabinet.Selection) string {
	if selection >= cabinet.FirstUserImpulseResponse {
		return "Response unavailable for this user IR"
	}
	return "Cabinet response unavailable"
}

func traceFrom(curve response.Curve, unavailable string) Trace {
	for _, point := range curve {
		if !point.Usable {
			continue
		}
		points := make([]Point, len(curve))
		for i, point := range curve {
			points[i] = Point{Hz: point.Hz}
			if point.Usable {
				db := point.DB
				points[i].DB = &db
			}
		}
		return Trace{Points: points}
	}
	return Trace{Note: unavailable}
}
