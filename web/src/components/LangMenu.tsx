import { ChevronDown, Globe } from 'lucide-react'
import { LANGS, LANG_LABEL } from '../../../shared/lang.ts'
import { currentLang, setLang, t } from '../i18n.ts'
import { Menu } from './Menu.tsx'

export function LangMenu() {
  return (
    <Menu label={t('เปลี่ยนภาษา')} icon={<Globe aria-hidden />} align="right" text={<><span className="wide-only">{LANG_LABEL[currentLang()]}</span><ChevronDown aria-hidden /></>}>
      {LANGS.map((l) => <button key={l} lang={l} data-close className={l === currentLang() ? 'active' : undefined} aria-pressed={l === currentLang()} onClick={() => setLang(l)}>{LANG_LABEL[l]}</button>)}
    </Menu>
  )
}
