#!/usr/bin/env python3
"""Resize a 1024x1024 brand PNG into Android mipmap launcher icons."""
import os
import sys

try:
    from PIL import Image
except ImportError:
    print("Pillow not installed; skipping custom icon generation.")
    sys.exit(0)

if len(sys.argv) < 2:
    print("Usage: embed-android-icons.py <icon-png-path>")
    sys.exit(1)

src = sys.argv[1]
if not os.path.exists(src):
    print(f"Icon source not found: {src}")
    sys.exit(0)

img = Image.open(src).convert("RGBA")
sizes = [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]
for density, px in sizes:
    out_dir = f"android/app/src/main/res/mipmap-{density}"
    os.makedirs(out_dir, exist_ok=True)
    resized = img.resize((px, px), Image.LANCZOS)
    resized.save(f"{out_dir}/ic_launcher.png")
    resized.save(f"{out_dir}/ic_launcher_round.png")
    resized.save(f"{out_dir}/ic_launcher_foreground.png")

print(f"Embedded custom Android launcher icons from {src}")
