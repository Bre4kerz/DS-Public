// Page background: two bundles of network cables, so the frosted glass has something to blur.
// Fixed and static, so it paints once; colors come from --band-* in index.css.

/** One cable per offset from the bundle's center line; `lit` ones use the accent band. */
const bundle = (count: number, lit: number[], path: (offset: number) => string) =>
  Array.from({ length: count }, (_, i) => ({
    d: path((i - (count - 1) / 2) * 24),
    band: lit.includes(i) ? 3 : i % 3 ? 2 : 1,
  }))

// Inner and outer cables change radius by their offset, which keeps the gaps even in the bends.
const CABLES = [
  ...bundle(8, [3], o => `M${1170 - o} -60V420A${190 - o} ${190 - o} 0 0 1 980 ${610 - o}H-60`),
  ...bundle(10, [3, 4, 7], o => `M-60 ${75 + o}H530A${190 - o} ${190 - o} 0 0 1 ${720 - o} 265V620A${190 + o} ${190 + o} 0 0 0 910 ${810 + o}H1450`),
]

export default function GlassBackdrop() {
  return (
    <div className="glass-backdrop" aria-hidden="true">
      <svg viewBox="0 0 1360 960" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" fill="none" strokeWidth="17">
        {CABLES.map(({ d, band }) => <path key={d} d={d} stroke={`rgb(var(--band-${band}))`} />)}
      </svg>
    </div>
  )
}
