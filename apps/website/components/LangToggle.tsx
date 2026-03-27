import { useLang } from '../i18n/context';

export function LangToggle() {
  const { lang, toggle } = useLang();

  return (
    <button
      onClick={toggle}
      style={{
        background: 'none',
        border: '1px solid var(--rp-c-divider)',
        borderRadius: '6px',
        padding: '4px 10px',
        cursor: 'pointer',
        fontSize: '13px',
        color: 'var(--rp-c-text-1)',
        marginLeft: '8px',
        whiteSpace: 'nowrap',
      }}
      title="Switch language"
    >
      {lang === 'en' ? '中文' : 'EN'}
    </button>
  );
}
