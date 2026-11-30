# Repository responsibilities

Use the [BIR-200 repository boundary skill](.agents/skills/bir-200-repository-boundary/SKILL.md) when designing, implementing, or reviewing changes that touch backup, patch, device, IR, or response behavior.

BIR-200 is the Wails desktop application for the BOSS IR-200. It owns the UI, native dialogs, editing sessions, and desktop workflows such as deciding when to save, selecting save and recovery locations, and reporting save results.

Make API changes in [bir-200-core](https://github.com/Dava96/bir-200-core) whenever a new capability or fix requires changes to how an ALB backup or the BOSS IR-200 itself is read, edited, saved, or otherwise manipulated. Core owns ALB codecs, patch and parameter validation, recovery-copy creation, safe file replacement, and device communication. Use the core APIs from this repository and update the pinned dependency once the core change is available.

Organize Go packages and React components by feature. Keep native integration and Wails bindings at the desktop boundary. Use the core's domain types and operations within Go and expose UI-specific data through bindings.

# Accessibility review

For every user-visible UI change, follow the [BIR-200 accessibility review skill](.agents/skills/bir-200-accessibility/SKILL.md). Exercise the changed flow with the keyboard and record the accessibility results in the pull request or handoff.

# Checks

Follow the core Go conventions enforced by `golangci-lint run ./...`. Use named constants for meaningful numeric values and fixed-width integers for stored fields in structs named `Block`. Keep Go source free of comments. The frontend asset embed directive in `main.go` is required for the desktop build.

Run `wails3 task check` from the repository root to regenerate bindings and run the Go and frontend checks. Edit Go service definitions to change generated bindings.

For every user-visible UI change, follow the [BIR-200 UI/UX testing skill](.agents/skills/bir-200-ui-testing/SKILL.md). Review the rendered change at multiple window sizes and record the visual results in the pull request or handoff.

# Bombadil coverage

Use the [BIR-200 Bombadil skill](.agents/skills/bir-200-bombadil/SKILL.md) when adding, extending, or diagnosing a Bombadil desktop campaign.
