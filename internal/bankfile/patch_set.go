package bankfile

import (
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/Dava96/bir-200-core/backup"
	"github.com/Dava96/bir-200-core/bank"
	"github.com/wailsapp/wails/v3/pkg/application"
)

const patchSetExtension = ".birpatches"
const patchSetFilter = "BIR-200 patch sets"

type PatchSetPreview struct {
	Names           []string `json:"names"`
	IncludesUserIRs bool     `json:"includesUserIRs"`
	UsesLocalIRs    bool     `json:"usesLocalIRs"`
}

func (s *Service) ExportPatchSet(ctx context.Context, edits, pending []PatchEdit, includeUserIRs bool) (string, error) {
	data, err := s.encodePatchSet(ctx, edits, pending, includeUserIRs)
	if err != nil {
		return "", err
	}
	app := application.Get()
	path, err := app.Dialog.SaveFile().
		AttachToWindow(app.Window.Current()).
		AddFilter(patchSetFilter, "*"+patchSetExtension).
		SetFilename("BIR-200 patches" + patchSetExtension).
		PromptForSingleSelection()
	if dialogCancelled(err) || err == nil && path == "" {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("export patch dialog: %w", err)
	}
	if !strings.EqualFold(filepath.Ext(path), patchSetExtension) {
		return "", fmt.Errorf("use the %s file extension to export patches", patchSetExtension)
	}
	if err := writePatchSet(path, data); err != nil {
		return "", fmt.Errorf("write patch set: %w", err)
	}
	return filepath.Base(path), nil
}

func (s *Service) encodePatchSet(ctx context.Context, edits, pending []PatchEdit, includeUserIRs bool) ([]byte, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil {
		return nil, fmt.Errorf("open a backup or connect the IR-200 to export patches")
	}
	patches := make([]*bank.Patch, 0, len(edits))
	for _, edit := range edits {
		data, err := edit.patch(s.current.file)
		if err != nil {
			return nil, fmt.Errorf("read memory %03d for export: %w", edit.Memory, err)
		}
		patches = append(patches, data.patch)
	}
	usesUserIRs := includeUserIRs && slices.ContainsFunc(patches, patchUsesUserIR)
	if usesUserIRs {
		ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
		defer cancel()
		if err := s.current.loadUserIRs(ctx); err != nil {
			return nil, err
		}
	}
	file := *s.current.file
	if usesUserIRs {
		if err := applyPendingPatchIRs(&file, pending); err != nil {
			return nil, err
		}
	}
	set := &backup.PatchSet{Patches: make([]backup.PatchSetEntry, 0, len(edits))}
	for index, patch := range patches {
		memory := edits[index].Memory
		if usesUserIRs && patchUsesUserIR(patch) {
			bundle, err := file.BundlePatch(patch)
			if err != nil {
				return nil, fmt.Errorf("include user IRs for memory %03d: %w", memory, err)
			}
			set.Patches = append(set.Patches, backup.PatchSetEntry{Patch: bundle.Patch, UserIRs: bundle.UserIRs})
		} else {
			record, err := patch.Encode()
			if err != nil {
				return nil, fmt.Errorf("encode memory %03d: %w", memory, err)
			}
			set.Patches = append(set.Patches, backup.PatchSetEntry{Patch: record})
		}
	}
	return set.Encode()
}

func writePatchSet(path string, data []byte) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".bir200-patches-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.Remove(file.Name()) }()
	_, writeErr := file.Write(data)
	closeErr := file.Close()
	if writeErr != nil {
		return writeErr
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(file.Name(), path)
}

func (s *Service) OpenPatchSet() (*PatchSetPreview, error) {
	app := application.Get()
	path, err := app.Dialog.OpenFile().
		AttachToWindow(app.Window.Current()).
		SetTitle("Import BIR-200 patches").
		AddFilter(patchSetFilter, "*"+patchSetExtension).
		PromptForSingleSelection()
	if dialogCancelled(err) || err == nil && path == "" {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("import patch dialog: %w", err)
	}
	return s.readPatchSet(path)
}

func dialogCancelled(err error) bool {
	return err != nil && err.Error() == "cancelled by user"
}

func (s *Service) readPatchSet(path string) (*PatchSetPreview, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.readOnly {
		return nil, fmt.Errorf("open an editable backup or connect the IR-200 first")
	}
	s.current.patchSet = nil
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open patch set: %w", err)
	}
	defer func() { _ = file.Close() }()
	data, err := io.ReadAll(io.LimitReader(file, backup.MaxPatchSetSize+1))
	if err != nil {
		return nil, fmt.Errorf("read patch set: %w", err)
	}
	set, err := backup.DecodePatchSet(data)
	if err != nil {
		return nil, fmt.Errorf("read patch set: %w", err)
	}
	if len(set.Patches) > len(s.current.file.UserPatch) {
		return nil, fmt.Errorf("the patch set contains more patches than the available memories")
	}
	preview := &PatchSetPreview{Names: make([]string, 0, len(set.Patches))}
	for _, entry := range set.Patches {
		patch, err := bank.DecodePatch(entry.Patch)
		if err != nil {
			return nil, err
		}
		name, err := patch.Name()
		if err != nil {
			return nil, err
		}
		preview.Names = append(preview.Names, name)
		preview.IncludesUserIRs = preview.IncludesUserIRs || len(entry.UserIRs) != 0
		preview.UsesLocalIRs = preview.UsesLocalIRs || len(entry.UserIRs) == 0 && patchUsesUserIR(patch)
	}
	s.current.patchSet = set
	return preview, nil
}

func (s *Service) PreparePatchSet(ctx context.Context, pending []PatchEdit) ([]*SharedPatch, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.current == nil || s.current.readOnly || s.current.patchSet == nil {
		return nil, fmt.Errorf("open a patch set first")
	}
	if slices.ContainsFunc(s.current.patchSet.Patches, func(entry backup.PatchSetEntry) bool {
		return len(entry.UserIRs) != 0
	}) || slices.ContainsFunc(pending, func(edit PatchEdit) bool {
		return strings.HasPrefix(edit.Replacement, sharedBundlePrefix)
	}) {
		ctx, cancel := context.WithTimeout(ctx, deviceTimeout)
		defer cancel()
		if err := s.current.loadUserIRs(ctx); err != nil {
			return nil, err
		}
	}
	file := *s.current.file
	if err := applyPendingPatchIRs(&file, pending); err != nil {
		return nil, err
	}
	file.UserPatch = slices.Clone(file.UserPatch)
	for _, edit := range pending {
		if edit.Replacement == "" && edit.Cab == nil {
			continue
		}
		data, err := edit.patch(s.current.file)
		if err != nil {
			return nil, fmt.Errorf("read staged memory %03d: %w", edit.Memory, err)
		}
		record, err := data.patch.Encode()
		if err != nil {
			return nil, fmt.Errorf("encode staged memory %03d: %w", edit.Memory, err)
		}
		file.UserPatch = append(file.UserPatch, record)
	}
	set, _, err := file.PreparePatchSet(s.current.patchSet)
	if err != nil {
		return nil, fmt.Errorf("prepare patch set: %w", err)
	}
	patches := make([]*SharedPatch, 0, len(set.Patches))
	for _, entry := range set.Patches {
		patch, err := bank.DecodePatch(entry.Patch)
		if err != nil {
			return nil, err
		}
		bundle := entry.PatchBundle()
		shared, err := newSharedPatch(patch, bundle)
		if err != nil {
			return nil, err
		}
		if bundle != nil {
			if err := file.ApplyPatchBundleIRs(bundle); err != nil {
				return nil, err
			}
			shared.IRs = bundledIROptions(&file, bundle)
		}
		patches = append(patches, shared)
	}
	s.current.patchSet = nil
	return patches, nil
}
