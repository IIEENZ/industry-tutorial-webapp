import type { ReactNode } from 'react'
import type { Machine } from '../../../shared/types.ts'

// ภาพประกอบวาดด้วยสีจากชุดสีของโปรเจกต์: n = น้ำเงิน, d = น้ำเงินเข้ม, c = ครีม, o = ส้ม, s = ฟ้าเทา (โลหะ)
const n = '#194769', d = '#0f3049', c = '#f6f6e9', o = '#f2855e', s = '#8fb4c4'

const ART: Record<string, ReactNode> = {
  lathe: <>
    <path d="M22 112h196v12H22z" fill={d} /><path d="M30 124h34v14H30zM176 124h34v14h-34z" fill={n} />
    <path d="M22 100h196v12H22z" fill={s} />
    <path d="M22 44h62v56H22z" fill={n} /><path d="M22 44h62v10H22z" fill={d} />
    <circle cx="38" cy="78" r="8" fill={c} /><path d="M38 78l4-5" stroke={o} strokeWidth="3" strokeLinecap="round" />
    <circle cx="60" cy="78" r="4" fill={o} /><circle cx="72" cy="78" r="4" fill={c} />
    <path d="M84 52h12v42H84z" fill={d} /><path d="M96 58h7v10h-7zM96 78h7v10h-7z" fill={s} />
    <path d="M100 64h72v18h-72z" fill={c} /><path d="M100 76h72v6h-72z" fill="#d9d9c4" />
    <path d="M172 73l10-6v12z" fill={s} /><path d="M182 60h26v40h-26z" fill={n} /><path d="M208 68h8v10h-8z" fill={d} />
    <path d="M126 92h30v8h-30z" fill={n} /><path d="M134 84h16v8h-16z" fill={d} /><path d="M139 80h6v6h-6z" fill={o} />
    <circle cx="141" cy="108" r="6" fill={c} stroke={d} strokeWidth="2" />
  </>,
  milling: <>
    <path d="M60 128h120v12H60z" fill={d} /><path d="M84 20h34v108H84z" fill={n} /><path d="M84 20h10v108H84z" fill={d} />
    <path d="M100 14h70v30h-70z" fill={n} /><path d="M100 14h70v9h-70z" fill={s} />
    <circle cx="112" cy="33" r="4" fill={o} /><path d="M140 44h22v18h-22z" fill={s} /><path d="M145 62h12v10h-12z" fill={d} />
    <path d="M147 72h8v14h-8z" fill={c} /><path d="M147 75l8 4M147 81l8 4" stroke={s} strokeWidth="2" />
    <path d="M118 100h96v10h-96z" fill={s} /><path d="M132 110h62v18h-62z" fill={n} />
    <path d="M132 86h38v14h-38z" fill={c} /><path d="M146 86h10v4h-10z" fill={o} />
    <path d="M124 90h8v10h-8zM170 90h8v10h-8z" fill={d} /><circle cx="218" cy="105" r="9" fill="none" stroke={d} strokeWidth="3" />
  </>,
  'drill-press': <>
    <path d="M78 128h84v12H78z" fill={d} /><path d="M90 22h12v106H90z" fill={s} />
    <path d="M80 18h84v32H80z" fill={n} /><path d="M80 18h84v9H80z" fill={d} /><circle cx="152" cy="39" r="4" fill={o} />
    <path d="M130 50h16v14h-16z" fill={s} /><path d="M133 64h10v8h-10z" fill={d} /><path d="M136 72h4v20l-2 4-2-4z" fill={c} stroke={s} />
    <path d="M164 40l26 22" stroke={d} strokeWidth="5" strokeLinecap="round" /><circle cx="191" cy="63" r="6" fill={o} />
    <path d="M86 104h80v8H86z" fill={n} /><path d="M120 94h36v10h-36z" fill={c} />
  </>,
  vernier: <>
    <path d="M34 58h180v20H34z" fill={s} /><path d="M34 58h26v62l-14 10V78H34z" fill={n} /><path d="M40 58l8-26h8v26z" fill={n} />
    <path d="M84 52h62v32H84z" fill={c} stroke={n} strokeWidth="3" /><path d="M84 82h20v34l-14 14z" fill={n} /><path d="M86 53V32h8l8 21z" fill={n} />
    <path d="M68 58v8M76 58v6M152 58v8M160 58v6M168 58v6M176 58v8M184 58v6M192 58v6M200 58v8" stroke={d} strokeWidth="2" />
    <path d="M92 84V74M100 84v-6M108 84v-6M116 84V74M124 84v-6M132 84v-6M140 84V74" stroke={d} strokeWidth="2" />
    <circle cx="120" cy="47" r="7" fill={o} /><path d="M214 65h14v5h-14z" fill={d} />
  </>,
  micrometer: <>
    <path d="M62 40v36a36 36 0 0 0 72 0V52" fill="none" stroke={n} strokeWidth="18" />
    <path d="M53 34h18v24H53z" fill={d} /><path d="M71 41h14v11H71z" fill={s} /><path d="M97 41h30v11H97z" fill={s} />
    <circle cx="91" cy="46.5" r="6" fill={o} />
    <path d="M124 32h36v29h-36z" fill={c} stroke={d} strokeWidth="2" /><path d="M130 47h28M134 41v12M141 43v8M148 41v12" stroke={d} strokeWidth="2" />
    <path d="M160 28h42v37h-42z" fill={n} /><path d="M170 28v37M178 28v37M186 28v37M194 28v37" stroke={d} strokeWidth="2" />
    <path d="M202 37h16v19h-16z" fill={o} />
  </>,
  'dial-gauge': <>
    <circle cx="120" cy="62" r="46" fill={n} /><circle cx="120" cy="62" r="37" fill={c} />
    <path d="M120 30v8M120 86v8M88 62h8M144 62h8M97 39l6 6M137 79l6 6M143 39l-6 6M103 79l-6 6" stroke={d} strokeWidth="3" />
    <path d="M120 62l17-21" stroke={o} strokeWidth="4" strokeLinecap="round" /><circle cx="120" cy="62" r="5" fill={d} />
    <path d="M114 107h12v18h-12z" fill={s} /><path d="M117 125h6v12h-6z" fill={d} /><circle cx="120" cy="139" r="4" fill={o} /><path d="M115 8h10v9h-10z" fill={d} />
  </>,
  'hand-drill': <>
    <path d="M86 38h78q10 0 10 11v14q0 11-10 11H86q-16 0-16-18t16-18z" fill={n} /><path d="M74 48h10M73 56h11M74 64h10" stroke={d} strokeWidth="3" />
    <path d="M174 44h14v24h-14z" fill={d} /><path d="M188 48h10v16h-10z" fill={s} /><path d="M198 54h32l5 2-5 2h-32z" fill={c} stroke={s} />
    <path d="M96 72h30l-6 46H90z" fill={n} /><path d="M126 76h8q3 10-6 16h-4z" fill={o} /><path d="M82 116h48v18H82z" fill={d} />
    <path d="M104 46h40v8h-40z" fill={s} />
  </>,
  grinder: <>
    <path d="M24 60h104v30H24q-8 0-8-15t8-15z" fill={n} /><path d="M34 66v18M42 66v18M50 66v18" stroke={d} strokeWidth="3" />
    <path d="M70 84h34v7H70z" fill={o} /><path d="M128 56h34v38h-34z" fill={s} /><path d="M138 42h14v14h-14z" fill={d} />
    <path d="M162 62h12v26h-12z" fill={d} />
    <circle cx="184" cy="92" r="35" fill={c} stroke={s} strokeWidth="3" /><circle cx="184" cy="92" r="9" fill={d} />
    <path d="M147 92a37 37 0 0 1 74 0l-12 0a25 25 0 0 0-50 0z" fill={n} />
  </>,
  welder: <>
    <path d="M42 46h98v78H42z" fill={n} /><path d="M42 46h98v12H42z" fill={d} /><path d="M70 46V34h42v12" fill="none" stroke={d} strokeWidth="6" />
    <circle cx="70" cy="80" r="12" fill={c} /><path d="M70 80l6-8" stroke={o} strokeWidth="4" strokeLinecap="round" />
    <path d="M94 70h34v5H94zM94 80h34v5H94zM94 90h34v5H94z" fill={d} /><circle cx="60" cy="110" r="5" fill={o} /><circle cx="80" cy="110" r="5" fill={c} />
    <path d="M52 124h16v8H52zM114 124h16v8h-16z" fill={d} />
    <path d="M80 112c20 34 70 34 82 2" fill="none" stroke={d} strokeWidth="4" /><path d="M156 110l26-30 9 8-26 30z" fill={s} /><path d="M184 82l18 22" stroke={c} strokeWidth="4" strokeLinecap="round" />
    <path d="M204 96l3 8 9 2-8 4-2 9-5-7-9 1 6-7-4-8 8 3z" fill={o} /><path d="M172 124h56v8h-56z" fill={s} />
  </>,
}

export function MachineArt({ machine }: { machine: Pick<Machine, 'art' | 'imageId' | 'name'> }) {
  if (machine.imageId) return <img className="art photo" src={`/api/files/${machine.imageId}`} alt="" loading="lazy" />
  return (
    <svg className="art" viewBox="0 0 240 150" aria-hidden>
      {ART[machine.art] ?? <>
        <path d="M60 46h120v70H60z" fill={n} /><path d="M60 46h120v14H60z" fill={d} /><circle cx="92" cy="88" r="16" fill={c} />
        <path d="M92 88l8-10" stroke={o} strokeWidth="4" strokeLinecap="round" /><path d="M124 78h40v6h-40zM124 92h40v6h-40z" fill={s} /><path d="M72 116h18v12H72zM150 116h18v12h-18z" fill={d} />
      </>}
    </svg>
  )
}
