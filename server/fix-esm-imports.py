
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
BACKUP = ROOT / "src-import-backup"

# Matches:
# import './file'
# import ... from './file'
# import('./file')
IMPORT_PATTERN = re.compile(
    r"""(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.\.?/[^'"]+)\2"""
)

def resolve_typescript_target(source_file: Path, specifier: str):
    target = (source_file.parent / specifier).resolve()

    # Do not alter imports that already have an extension.
    if target.suffix:
        return None

    candidates = [
        target.with_suffix(".ts"),
        target.with_suffix(".tsx"),
        target.with_suffix(".mts"),
        target.with_suffix(".cts"),
        target / "index.ts",
        target / "index.tsx",
    ]

    return next((candidate for candidate in candidates if candidate.is_file()), None)


if not SRC.is_dir():
    raise SystemExit(f"Source directory not found: {SRC}")

changed_files = 0
changed_imports = 0

for file in SRC.rglob("*.ts"):
    original = file.read_text(encoding="utf-8")
    file_changes = 0

    def replace_import(match):
        global changed_imports

        prefix, quote, specifier = match.groups()

        # Already has an extension.
        if Path(specifier).suffix:
            return match.group(0)

        target = resolve_typescript_target(file, specifier)

        # Only change imports whose TypeScript target exists.
        if target is None:
            return match.group(0)

        changed_imports += 1
        nonlocal_counter[0] += 1
        return f"{prefix}{quote}{specifier}.js{quote}"

    nonlocal_counter = [0]
    updated = IMPORT_PATTERN.sub(replace_import, original)
    file_changes = nonlocal_counter[0]

    if updated != original:
        relative_path = file.relative_to(SRC)
        backup_path = BACKUP / relative_path
        backup_path.parent.mkdir(parents=True, exist_ok=True)

        # Preserve the original before changing it.
        if not backup_path.exists():
            shutil.copy2(file, backup_path)

        file.write_text(updated, encoding="utf-8")
        changed_files += 1

print(f"Files updated: {changed_files}")
print(f"Imports updated: {changed_imports}")
print(f"Backups saved in: {BACKUP}")
