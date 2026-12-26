---
name: release
description: Make a release of this site - production build, 7-Zip archive of output/ in releases/, and a local git tag. Use whenever the user asks for a release, to package or archive the build, or to tag a version, even if they name only one of those steps. Does not push or deploy.
---

# Release

Run from the project root:

```powershell
pwsh -File .claude/skills/release/release.ps1
```

The script checks that the branch is `main` with nothing uncommitted and that today's archive and tag do not exist yet, then builds for production, writes `releases/YYYY-MM-DD.7z` and creates the lightweight tag `vYYYY-MM-DD`.

If it stops, report why and let the user decide. Do not work around a check: no committing, stashing, switching branch, or deleting or overwriting an archive or tag on your own.

## The user does the rest

Never push and never upload to the host: the user does those, and anything else that is hard to undo. Finish by saying what was created and giving them the push command the script prints.
