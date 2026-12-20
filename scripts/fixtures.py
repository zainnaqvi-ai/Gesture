"""Reconstruct the device-held-out replay from the published V2 archive."""
import json
import math
from pathlib import Path
import struct
import sys
import zipfile

out = Path(".validation")
out.mkdir(exist_ok=True)
groups = {}
prefix = "PakistanSignLanguageDatasetV2/webcam_data/"
exclude = {"test_word", "test2", "nothing", "s", "bird"}
with zipfile.ZipFile(sys.argv[1]) as archive:
    for item in archive.infolist():
        if not item.filename.startswith(prefix) or not item.filename.endswith(".npy"):
            continue
        label, sample, frame = item.filename[len(prefix):].split("/")
        if label in exclude:
            continue
        frames = groups.setdefault((label, sample), {})
        i = int(frame[:-4])
        if i in frames or item.file_size not in (128 + 126 * 4, 128 + 126 * 8):
            raise ValueError("Unexpected archive layout")
        data = archive.read(item)
        kind = "d" if b"'<f8'" in data[:128] else "f" if b"'<f4'" in data[:128] else None
        if not kind or b"(126,)" not in data[:128] or not data.startswith(b"\x93NUMPY"):
            raise ValueError("Unexpected landmark type")
        values = struct.unpack("<126" + kind, data[128:])
        if not all(map(math.isfinite, values)):
            raise ValueError("Non-finite landmarks")
        frames[i] = struct.pack("<126f", *values)

truth = []
with (out / "forty-clips.bin").open("wb") as clips:
    for (label, _), frames in groups.items():
        if frames.keys() != set(range(60)) or sum(any(v) for v in frames.values()) < 30:
            continue
        truth.append(label)
        clips.writelines(frames[i] for i in range(60))
if len(truth) != 1209:
    raise ValueError("Archive does not match the evaluated release")
(out / "forty.json").write_text(json.dumps({"truth": truth}), encoding="utf8")
print(len(truth), "webcam sequences")
