"""
Slice and optimize AI-generated raw sheets in tools/_raw_assets/ into crisp WebP game sprites
inside fishing/assets/, plus build visual review contact sheets.

Upgraded component-aware slicer:
- Preserves native alpha from gpt-image-2.6-flare (or flood-fill removes solid backgrounds if opaque).
- Labels connected components across the full sheet first, assigning each component to the grid cell
  with the majority of its opaque pixels — so diagonal overhanging items (e.g. fishing rod tips)
  NEVER get clipped and NEVER leave stray fragments in neighboring cells!
- Exports compact WebP sprites and updates fishing/assets/manifest.json.
"""

import json
import sys
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "tools" / "_raw_assets"
OUT_DIR = ROOT / "fishing" / "assets"
SPEC_JSON = ROOT / "tools" / "_raw_assets" / "_spec_export.json"


def has_real_transparency(img: Image.Image) -> bool:
    if img.mode != "RGBA":
        return False
    alpha = img.getchannel("A")
    lo, _ = alpha.getextrema()
    if lo >= 250:
        return False
    w, h = img.size
    corners = [
        alpha.getpixel((2, 2)),
        alpha.getpixel((w - 3, 2)),
        alpha.getpixel((2, h - 3)),
        alpha.getpixel((w - 3, h - 3)),
    ]
    return sum(1 for c in corners if c < 30) >= 3


def remove_solid_bg_floodfill(img: Image.Image, tol: int = 28) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    samples = []
    for x in range(0, w, max(1, w // 16)):
        samples.append(px[x, 0][:3])
        samples.append(px[x, h - 1][:3])
    for y in range(0, h, max(1, h // 16)):
        samples.append(px[0, y][:3])
        samples.append(px[w - 1, y][:3])
    bg = tuple(sorted(s[c] for s in samples)[len(samples) // 2] for c in range(3))

    def dist(rgb):
        return max(abs(rgb[0] - bg[0]), abs(rgb[1] - bg[1]), abs(rgb[2] - bg[2]))

    visited = bytearray(w * h)
    q = deque()

    def seed(x, y):
        idx = y * w + x
        if not visited[idx] and dist(px[x, y][:3]) <= tol:
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and dist(px[nx, ny][:3]) <= tol:
                    visited[idx] = 1
                    q.append((nx, ny))
    return rgba


def find_valley_cuts(alpha_img: Image.Image, count: int, axis: int) -> list[int]:
    w, h = alpha_img.size
    size = w if axis == 0 else h
    cuts = [0]
    px = alpha_img.load()
    for i in range(1, count):
        nominal = int(round(size * i / count))
        margin = int(size / count * 0.2)
        lo = max(1, nominal - margin)
        hi = min(size - 1, nominal + margin)
        best_pos = nominal
        best_score = 10**18
        for pos in range(lo, hi + 1):
            if axis == 0:
                dens = sum(1 for y in range(0, h, 2) if px[pos, y] > 24)
            else:
                dens = sum(1 for x in range(0, w, 2) if px[x, pos] > 24)
            score = dens * 100 + abs(pos - nominal)
            if score < best_score:
                best_score = score
                best_pos = pos
        cuts.append(best_pos)
    cuts.append(size)
    return cuts


def extract_components_by_cell(rgba: Image.Image, cols: int, rows: int) -> list[Image.Image]:
    """
    Connected-component slicing on downsampled-then-mapped or exact mask:
    Assigns every connected opaque component to the grid cell owning the majority of its pixels,
    so overhanging rod tips or tails stay intact with their owner sprite and vanish from neighbor cells.
    """
    w, h = rgba.size
    alpha = rgba.getchannel("A")
    # Downscale 2x for super fast connected-component labeling in pure Python
    sw, sh = w // 2, h // 2
    small_a = alpha.resize((sw, sh), Image.Resampling.BILINEAR)
    sa = small_a.load()

    x_cuts = [c // 2 for c in find_valley_cuts(alpha, cols, axis=0)]
    y_cuts = [c // 2 for c in find_valley_cuts(alpha, rows, axis=1)]
    x_cuts[-1] = sw
    y_cuts[-1] = sh

    def cell_of(x: int, y: int) -> int:
        c = 0
        while c + 1 < cols and x >= x_cuts[c + 1]:
            c += 1
        r = 0
        while r + 1 < rows and y >= y_cuts[r + 1]:
            r += 1
        return r * cols + c

    labels = [-1] * (sw * sh)
    comp_owner = []
    comp_pixels = []
    comp_bbox = []
    q = deque()

    for y in range(sh):
        row_off = y * sw
        for x in range(sw):
            idx = row_off + x
            if labels[idx] != -1 or sa[x, y] <= 18:
                continue
            cid = len(comp_owner)
            labels[idx] = cid
            q.append((x, y))
            counts = {}
            minx = maxx = x
            miny = maxy = y
            total = 0
            while q:
                cx, cy = q.popleft()
                total += 1
                if cx < minx: minx = cx
                if cx > maxx: maxx = cx
                if cy < miny: miny = cy
                if cy > maxy: maxy = cy
                cell_id = cell_of(cx, cy)
                counts[cell_id] = counts.get(cell_id, 0) + 1
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1),
                               (cx - 1, cy - 1), (cx + 1, cy - 1), (cx - 1, cy + 1), (cx + 1, cy + 1)):
                    if 0 <= nx < sw and 0 <= ny < sh:
                        nidx = ny * sw + nx
                        if labels[nidx] == -1 and sa[nx, ny] > 18:
                            labels[nidx] = cid
                            q.append((nx, ny))
            owner = max(counts.items(), key=lambda kv: kv[1])[0]
            comp_owner.append(owner)
            comp_pixels.append(total)
            comp_bbox.append((minx, miny, maxx, maxy))

    # For each cell, find its largest main component; reassign tiny distant border flecks to nearest large neighbor component if closer
    num_cells = rows * cols
    main_comp_per_cell = {}
    for cid, owner in enumerate(comp_owner):
        if owner not in main_comp_per_cell or comp_pixels[cid] > comp_pixels[main_comp_per_cell[owner]]:
            main_comp_per_cell[owner] = cid

    def bbox_dist(b1, b2):
        dx = max(0, max(b1[0] - b2[2], b2[0] - b1[2]))
        dy = max(0, max(b1[1] - b2[3], b2[1] - b1[3]))
        return (dx * dx + dy * dy) ** 0.5

    # Reassign tiny disconnected tips (like a detached fishing rod tip crossing into neighbor cell)
    for cid, owner in enumerate(list(comp_owner)):
        main_cid = main_comp_per_cell.get(owner)
        if main_cid is None or cid == main_cid:
            continue
        if comp_pixels[cid] < comp_pixels[main_cid] * 0.04:
            d_own = bbox_dist(comp_bbox[cid], comp_bbox[main_cid])
            best_owner = owner
            best_d = d_own
            for other_cell, other_main in main_comp_per_cell.items():
                if other_cell == owner:
                    continue
                d_other = bbox_dist(comp_bbox[cid], comp_bbox[other_main])
                if d_other + 6 < best_d:
                    best_d = d_other
                    best_owner = other_cell
            comp_owner[cid] = best_owner

    # Build extracted full-res sprite for each cell using component mask
    results = []
    for cell_id in range(num_cells):
        cids = [cid for cid, ow in enumerate(comp_owner) if ow == cell_id]
        if not cids:
            results.append(Image.new("RGBA", (64, 64), (0, 0, 0, 0)))
            continue
        minx = max(0, min(comp_bbox[c][0] for c in cids) - 2)
        miny = max(0, min(comp_bbox[c][1] for c in cids) - 2)
        maxx = min(sw - 1, max(comp_bbox[c][2] for c in cids) + 2)
        maxy = min(sh - 1, max(comp_bbox[c][3] for c in cids) + 2)

        cid_set = set(cids)
        # Create small binary mask for just this cell's components
        mw = maxx - minx + 1
        mh = maxy - miny + 1
        mask_small = Image.new("L", (mw, mh), 0)
        mp = mask_small.load()
        for yy in range(miny, maxy + 1):
            roff = yy * sw
            for xx in range(minx, maxx + 1):
                if labels[roff + xx] in cid_set:
                    mp[xx - minx, yy - miny] = 255
        # Dilate 1px on small mask (=2px full-res) to keep soft antialiased sprite borders intact
        from PIL import ImageFilter
        mask_small = mask_small.filter(ImageFilter.MaxFilter(3))

        fx0, fy0 = minx * 2, miny * 2
        fx1, fy1 = min(w, (maxx + 1) * 2), min(h, (maxy + 1) * 2)
        crop = rgba.crop((fx0, fy0, fx1, fy1))
        mask_full = mask_small.resize(crop.size, Image.Resampling.BILINEAR)
        # Multiply alpha with mask_full
        r_ch, g_ch, b_ch, a_ch = crop.split()
        a_px = a_ch.load()
        m_px = mask_full.load()
        cw, ch = crop.size
        for yy in range(ch):
            for xx in range(cw):
                if m_px[xx, yy] < 128:
                    a_px[xx, yy] = 0
        results.append(Image.merge("RGBA", (r_ch, g_ch, b_ch, a_ch)))
    return results


def trim_and_pad(cell: Image.Image, target_size: int, pad_ratio: float = 0.055) -> Image.Image:
    rgba = cell.convert("RGBA")
    alpha = rgba.getchannel("A")
    mask = alpha.point(lambda p: 255 if p > 18 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    inner = int(round(target_size * (1 - pad_ratio * 2)))
    scale = min(inner / cw, inner / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def process_job(job: dict, manifest: dict):
    raw_path = RAW_DIR / f"{job['id']}.png"
    if not raw_path.exists():
        return []

    produced = []
    img = Image.open(raw_path)

    if job["kind"] == "scene":
        out_rel = job["out"]
        out_path = OUT_DIR / out_rel
        out_path.parent.mkdir(parents=True, exist_ok=True)
        rgb = img.convert("RGB")
        target_w = job.get("targetWidth", 1280)
        target_h = int(round(rgb.height * target_w / rgb.width))
        rgb = rgb.resize((target_w, target_h), Image.Resampling.LANCZOS)
        rgb.save(out_path, "WEBP", quality=86, method=6)
        manifest[out_rel] = {"w": target_w, "h": target_h, "kind": "scene"}
        produced.append((out_rel, out_path))
        print(f"[SCENE] {out_rel} ({target_w}x{target_h}, {out_path.stat().st_size // 1024} KB)")
        return produced

    if has_real_transparency(img):
        rgba = img.convert("RGBA")
        bg_mode = "native-alpha"
    else:
        rgba = remove_solid_bg_floodfill(img)
        bg_mode = "floodfill"

    cells = extract_components_by_cell(rgba, job["cols"], job["rows"])
    target_px = job.get("targetPx", 256)

    for idx, item in enumerate(job["items"]):
        out_img = trim_and_pad(cells[idx], target_px)
        out_rel = item["out"]
        out_path = OUT_DIR / out_rel
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_img.save(out_path, "WEBP", quality=90, method=6)
        manifest[out_rel] = {"w": target_px, "h": target_px, "kind": job["kind"]}
        produced.append((out_rel, out_path))

    print(f"[SHEET] {job['id']} ({bg_mode}, {job['cols']}x{job['rows']}) -> {len(produced)} sprites @ {target_px}px")
    return produced


def build_contact_sheet(produced_items: list[tuple[str, Path]], out_path: Path):
    if not produced_items:
        return
    tile = 144
    cols = min(8, max(1, len(produced_items)))
    rows = (len(produced_items) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * tile, rows * (tile + 20)), (238, 236, 250, 255))
    draw = ImageDraw.Draw(sheet)

    for i, (label, path) in enumerate(produced_items):
        r, c = divmod(i, cols)
        x0, y0 = c * tile, r * (tile + 20)
        for cy in range(0, tile, 16):
            for cx in range(0, tile, 16):
                col = (255, 255, 255, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (224, 222, 240, 255)
                draw.rectangle([x0 + cx, y0 + cy, x0 + cx + 15, y0 + cy + 15], fill=col)
        im = Image.open(path).convert("RGBA")
        im.thumbnail((tile - 10, tile - 10), Image.Resampling.LANCZOS)
        sheet.paste(im, (x0 + (tile - im.width) // 2, y0 + (tile - im.height) // 2), im)
        draw.rectangle([x0, y0, x0 + tile - 1, y0 + tile - 1], outline=(90, 79, 216, 255), width=1)
        short = Path(label).stem[:18]
        draw.text((x0 + 4, y0 + tile + 3), short, fill=(29, 26, 74, 255))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out_path, "PNG")
    print(f"[REVIEW] Saved contact sheet: {out_path}")


def main():
    if not SPEC_JSON.exists():
        print(f"Missing {SPEC_JSON}; run tools/gen-assets.mjs first.")
        sys.exit(1)

    only = None
    for arg in sys.argv[1:]:
        if arg.startswith("--only="):
            only = set(x.strip() for x in arg.split("=", 1)[1].split(",") if x.strip())

    jobs = json.loads(SPEC_JSON.read_text(encoding="utf-8"))
    if only:
        jobs = [j for j in jobs if j["id"] in only]

    manifest_path = OUT_DIR / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}

    all_produced = []
    for job in jobs:
        all_produced.extend(process_job(job, manifest))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    sprite_items = [(rel, p) for rel, p in all_produced if not rel.startswith("scenes/")]
    if sprite_items:
        tag = "preview_styletest" if only else "preview_all_sprites"
        chunk = 64
        for idx in range(0, len(sprite_items), chunk):
            build_contact_sheet(sprite_items[idx : idx + chunk], RAW_DIR / f"{tag}_{idx // chunk + 1}.png")


if __name__ == "__main__":
    main()
