import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { t } from '../i18n.ts'

/** กล่องโต้ตอบ ใช้ <dialog> ของเบราว์เซอร์ จึงได้การกักโฟกัสและปุ่ม Esc มาด้วย */
export function Dialog({ title, onClose, children, wide, locked }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; locked?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : undefined} aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); if (!locked) onClose() }}
      onMouseDown={(e) => e.target === ref.current && !locked && onClose()}>
      <div className="dialog-body">
        <header><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label={t('ปิด')} onClick={onClose} disabled={locked}><X /></button></header>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, children, action, onConfirm, onClose }: { title: string; children: ReactNode; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="prose">{children}</div>
      <div className="actions"><button type="button" className="btn quiet" onClick={onClose}>{t('ยกเลิก')}</button><button type="button" className="btn primary" onClick={onConfirm}>{action}</button></div>
    </Dialog>
  )
}
