/*
  List with a spring-driven selection indicator, staggered entrance and scroll fades.
  Adapted from React Bits' AnimatedList (https://reactbits.dev, MIT): same spring
  integrator, fade mask and entrance poses, rewritten for Tailwind 3 and the theme
  tokens, and controlled from outside (the search box and the client rail own the
  selection and the keyboard).
*/
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'

type AnimatedListProps<T> = {
  items: T[]
  getKey: (item: T, index: number) => string
  renderItem: (item: T, index: number, selected: boolean) => ReactNode
  /** Rendered above an item, outside it (e.g. a group heading); the indicator skips it. */
  renderBefore?: (item: T, index: number) => ReactNode
  selectedIndex: number
  onChoose: (item: T, index: number) => void
  onHoverIndex?: (index: number) => void
  /** Element id for each option, for aria-activedescendant. */
  optionId?: (index: number) => string
  /** ARIA role of each option; 'option' inside a listbox. */
  optionRole?: string
  /** Scroll the selected item into view when it changes (keyboard navigation). */
  followSelection?: boolean
  animation?: 'pop' | 'fade' | 'none'
  stagger?: number
  fadeSize?: number
  /** Must position the list (relative or absolute): the indicator is laid out inside it. */
  className?: string
  itemClassName?: string
  style?: CSSProperties
  as?: 'div' | 'ul'
  listProps?: Record<string, unknown>
}

const HIDDEN = {
  pop: 'translate3d(0, 10px, 0) scale(0.92)',
  fade: 'translate3d(0, 4px, 0)',
}

// The entrance uses the original's springy linear() ease, defined in index.css (.animated-list__item).

const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

const FADE_MASK = (() => {
  const steps = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]
  const top = steps.map(t => `rgba(0, 0, 0, ${smootherstep(t).toFixed(3)}) calc(var(--al-fade-top) * ${t})`)
  const bottom = [...steps].reverse().map(t => `rgba(0, 0, 0, ${smootherstep(t).toFixed(3)}) calc(100% - var(--al-fade-bottom) * ${t})`)
  return `linear-gradient(to bottom, ${[...top, ...bottom].join(', ')})`
})()

/** Only the first screenful gets a staggered entrance; the rest appear at once. */
const MAX_STAGGERED = 14

export default function AnimatedList<T>({
  items,
  getKey,
  renderItem,
  renderBefore,
  selectedIndex,
  onChoose,
  onHoverIndex,
  optionId,
  optionRole = 'option',
  followSelection = true,
  animation = 'pop',
  stagger = 0.03,
  fadeSize = 40,
  className = '',
  itemClassName = '',
  style,
  as = 'div',
  listProps,
}: AnimatedListProps<T>) {
  const viewportRef = useRef<HTMLDivElement & HTMLUListElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef<(HTMLElement | null)[]>([])
  const motion = useRef({ y: 0, h: 0, vy: 0, vh: 0, ty: 0, th: 0, ready: false, raf: 0, last: 0 })
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const pose = reduced || animation === 'none' ? null : HIDDEN[animation]

  // Scroll fades: grow from 0 to fadeSize as the list scrolls away from each end.
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = viewport
      viewport.style.setProperty('--al-fade-top', `${Math.min(fadeSize, Math.max(0, scrollTop)).toFixed(1)}px`)
      viewport.style.setProperty('--al-fade-bottom', `${Math.min(fadeSize, Math.max(0, scrollHeight - clientHeight - scrollTop)).toFixed(1)}px`)
    }
    update()
    viewport.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    return () => { viewport.removeEventListener('scroll', update); observer.disconnect() }
  }, [fadeSize, items.length])

  // Spring the indicator to the selected item (critically damped, as in the original).
  useLayoutEffect(() => {
    const indicator = indicatorRef.current
    const state = motion.current
    if (!indicator) return
    const write = () => {
      indicator.style.transform = `translate3d(0, ${state.y.toFixed(2)}px, 0)`
      indicator.style.height = `${state.h.toFixed(2)}px`
    }
    const frame = (now: number) => {
      state.raf = 0
      const dt = Math.min(0.05, (now - state.last) / 1000 || 0)
      state.last = now
      const omega = 30
      const zeta = 0.78
      const steps = Math.max(1, Math.ceil(dt / (1 / 240)))
      const h = dt / steps
      for (let i = 0; i < steps; i++) {
        state.vy += (omega * omega * (state.ty - state.y) - 2 * zeta * omega * state.vy) * h
        state.vh += (omega * omega * (state.th - state.h) - 2 * zeta * omega * state.vh) * h
        state.y += state.vy * h
        state.h += state.vh * h
      }
      const moving = Math.abs(state.ty - state.y) > 0.05 || Math.abs(state.th - state.h) > 0.05 || Math.abs(state.vy) + Math.abs(state.vh) > 0.5
      if (!moving) { state.y = state.ty; state.h = state.th; state.vy = state.vh = 0 }
      write()
      if (moving) state.raf = requestAnimationFrame(frame)
    }
    const place = (snap: boolean) => {
      const item = itemRefs.current[selectedIndex]
      if (!item) { indicator.style.opacity = '0'; state.ready = false; return }
      indicator.style.opacity = '1'
      indicator.style.left = `${item.offsetLeft}px`
      indicator.style.width = `${item.offsetWidth}px`
      state.ty = item.offsetTop
      state.th = item.offsetHeight
      if (snap || reduced || !state.ready) {
        state.y = state.ty; state.h = state.th; state.vy = state.vh = 0; state.ready = true
        write()
        return
      }
      if (!state.raf) { state.last = performance.now(); state.raf = requestAnimationFrame(frame) }
    }
    place(false)
    const viewport = viewportRef.current
    const observer = new ResizeObserver(() => place(true))
    if (viewport) observer.observe(viewport)
    return () => observer.disconnect()
  }, [selectedIndex, items, reduced])

  useEffect(() => () => cancelAnimationFrame(motion.current.raf), [])

  // Keep the selected item visible, clear of the fades.
  useEffect(() => {
    const viewport = viewportRef.current
    const item = itemRefs.current[selectedIndex]
    if (!followSelection || !viewport || !item) return
    const top = item.offsetTop
    const bottom = top + item.offsetHeight
    const margin = Math.min(fadeSize, Math.max(0, (viewport.clientHeight - item.offsetHeight) / 2))
    if (top < viewport.scrollTop + margin) viewport.scrollTo({ top: Math.max(0, top - margin), behavior: reduced ? 'auto' : 'smooth' })
    else if (bottom > viewport.scrollTop + viewport.clientHeight - margin) viewport.scrollTo({ top: bottom - viewport.clientHeight + margin, behavior: reduced ? 'auto' : 'smooth' })
  }, [selectedIndex, followSelection, fadeSize, reduced])

  itemRefs.current.length = items.length
  const Tag = as
  const ItemTag = as === 'ul' ? 'li' : 'div'

  return (
    <Tag
      ref={viewportRef}
      {...listProps}
      className={`[--al-fade-bottom:0px] [--al-fade-top:0px] ${className}`}
      style={{ maskImage: FADE_MASK, WebkitMaskImage: FADE_MASK, ...style }}
    >
      <span ref={indicatorRef} aria-hidden="true" className="animated-list__indicator pointer-events-none absolute left-0 top-0 h-0 rounded-control opacity-0 transition-opacity duration-200" />
      {items.map((item, index) => {
        const selected = index === selectedIndex
        const delay = pose && index < MAX_STAGGERED ? `${(index * stagger).toFixed(3)}s` : '0s'
        return (
          <ItemTag key={getKey(item, index)} className="contents">
            {renderBefore?.(item, index)}
            <div
              ref={element => { itemRefs.current[index] = element }}
              id={optionId?.(index)}
              role={optionRole}
              aria-selected={optionRole === 'option' ? selected : undefined}
              data-selected={selected ? '' : undefined}
              onPointerEnter={onHoverIndex ? () => onHoverIndex(index) : undefined}
              onClick={() => onChoose(item, index)}
              className={`animated-list__item relative z-[1] cursor-pointer ${itemClassName}`}
              style={pose ? ({ '--al-from': pose, animationDelay: delay } as CSSProperties) : { animation: 'none' }}
            >
              {renderItem(item, index, selected)}
            </div>
          </ItemTag>
        )
      })}
    </Tag>
  )
}
