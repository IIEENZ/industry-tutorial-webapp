import { useEffect, useRef, type ReactNode } from 'react'

/** เมนูที่กางออกจากปุ่ม ปิดเองเมื่อกดที่อื่นหรือกด Esc */
export function Menu({ label, icon, children, align = 'left', text }: { label: string; icon: ReactNode; children: ReactNode; align?: 'left' | 'right'; text?: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (e: Event) => {
      const el = ref.current
      if (!el?.open) return
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !el.contains(e.target as Node)) el.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])
  return (
    <details className={`menu ${align}`} ref={ref}>
      <summary className={text ? 'icon-btn with-text' : 'icon-btn'} aria-label={label} title={label}>{icon}{text}</summary>
      <div className="menu-body" onClick={(e) => (e.target as Element).closest('[data-close]') && ref.current && (ref.current.open = false)}>{children}</div>
    </details>
  )
}
