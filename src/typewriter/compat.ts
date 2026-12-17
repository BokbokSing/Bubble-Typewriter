// The shared art catalog uses these two methods. Keep its original source
// untouched, while allowing the independent tool to run on older WebViews.
if (!Array.prototype.at) Object.defineProperty(Array.prototype, 'at', {
  configurable: true, writable: true,
  value: function<T>(this: T[], index: number) { const i = Math.trunc(index) || 0; return this[i < 0 ? this.length + i : i]; },
});
if (!String.prototype.replaceAll) Object.defineProperty(String.prototype, 'replaceAll', {
  configurable: true, writable: true,
  value: function(this: string, search: string | RegExp, replacement: string) {
    if (search instanceof RegExp) { if (!search.global) throw new TypeError('replaceAll requires a global expression'); return String(this).replace(search, replacement); }
    return String(this).split(String(search)).join(replacement);
  },
});
