import { Check, X } from 'lucide-react'
import type { SimStep } from '../../../shared/types.ts'
import { t, translateAny } from '../i18n.ts'

export function StepList({ steps }: { steps: SimStep[] }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={i} className={s.passed ? 'passed' : 'missed'}>
          {s.passed ? <Check aria-label={t('ผ่าน')} /> : <X aria-label={t('พลาด')} />}
          <span>{translateAny(s.name)}{s.note && <small>{translateAny(s.note)}</small>}</span>
        </li>
      ))}
    </ol>
  )
}
