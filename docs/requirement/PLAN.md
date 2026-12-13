# Mindsprite — Release and Post-1.0 Planning

This plan tracks remaining v1.0.0 publication work and future planning. M01–M07 implementation history is recorded in [FEATURE_LIST.md](../../FEATURE_LIST.md); local completion does not imply a published release.

## Remaining v1.0.0 Work

### CI and Hosting (M01)

- [ ] Verify the prepared GitHub Actions CI workflow remotely.
- [ ] Configure repository GitHub Pages and verify the manual deployment workflow.

### Publication (M07)

- [ ] Create GitHub Release.
- [ ] Deploy Production Release.

Follow the [Release handoff](../RELEASE.md) for publication gates and owner commands. Actual Edge/Safari UI, assistive technology and physical disk exhaustion remain unverified owner gates; see the [Validation record](../RELEASE_VALIDATION.md) for local evidence and limits. Keep publication tasks open until the corresponding remote action is verified.

## After v1.0.0

No post-1.0 milestone, version or delivery date is committed yet. P2 and P3 in [REQUIREMENTS.md](REQUIREMENTS.md) are candidate priorities, not approved implementation scope:

- **P2:** Product extensions such as project tags/templates, asset organization, animated WebP/APNG import, additional editing tools, animation events/transitions, texture packing, engine-specific exporters and localization.
- **P3:** Longer-term capabilities such as version history, local AI background removal, hitbox editing and animation state machines.

These examples are not an exhaustive backlog. Consult REQUIREMENTS.md and the implemented feature list before selecting work; a priority label alone does not establish whether a feature is already implemented.

For each proposed increment:

1. Identify the user need, requirement references and any remaining validation gaps.
2. Define a small vertical slice, acceptance criteria and explicit exclusions.
3. Assess compatibility, storage/data migration, browser support and dependency impact.
4. Obtain scope approval before implementation; record only agreed work as a milestone checklist.
5. Apply the [Definition of Done](../../AGENTS.md#definition-of-done) and relevant release gates.

## Document Responsibilities

- [REQUIREMENTS.md](REQUIREMENTS.md): Product requirements, priorities and architecture intent.
- [FEATURE_LIST.md](../../FEATURE_LIST.md): Completed M01–M07 feature checklist.
- [AGENTS.md](../../AGENTS.md): Development rules, architecture constraints, testing policy and Definition of Done.
- [Development Guidelines](../DEVELOPMENT.md): Setup, commands and development verification.
- [Release handoff](../RELEASE.md): Publication procedure and owner gates.
- [Validation record](../RELEASE_VALIDATION.md): Measured results, environment and unverified limits.
- [CHANGELOG.md](../../CHANGELOG.md): Release change history and Unreleased status.
