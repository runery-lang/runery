"""Build deterministic, single-root downloads. Only called on a fresh local build."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import sys


def archive(folder, destination, name):
    files = {}
    for path in sorted(folder.rglob("*")):
        if path.is_symlink():
            raise ValueError(f"Unexpected link in release: {path}")
        if path.is_file():
            files[name + "/" + path.relative_to(folder).as_posix()] = path.read_bytes()
    with ZipFile(destination, "x") as out:
        for filename, data in files.items():
            entry = ZipInfo(filename, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            out.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(destination) as check:
        if check.testzip() is not None or list(files) != check.namelist():
            raise ValueError(f"Invalid release archive: {destination}")
        for filename, data in files.items():
            if data != check.read(filename):
                raise ValueError(f"File changed in archive: {filename}")


if __name__ == "__main__":
    root = Path(sys.argv[1])
    version = sys.argv[2]
    archive(root / "Runery", root / f"Runery-{version}.zip", "Runery")
