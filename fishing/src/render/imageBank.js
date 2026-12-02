// Lazy + preloaded Image cache for crisp Canvas 2D rendering of all WebP sprites & scenes.

class ImageBank {
  constructor() {
    this._cache = new Map();
  }

  get(src) {
    if (!src) return null;
    let entry = this._cache.get(src);
    if (!entry) {
      const img = new Image();
      img.decoding = 'async';
      entry = { img, loaded: false, failed: false };
      img.onload = () => { entry.loaded = true; };
      img.onerror = () => { entry.failed = true; };
      img.src = src;
      this._cache.set(src, entry);
    }
    return entry.loaded ? entry.img : null;
  }

  preload(srcs = []) {
    for (const s of srcs) this.get(s);
  }
}

export const imageBank = new ImageBank();
