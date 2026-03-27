import { useLang } from '../i18n/context';

export function HomePage() {
  const { t } = useLang();

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '60px 24px' }}>
      {/* Hero */}
      <div style={{ textAlign: 'center', marginBottom: '64px' }}>
        <h1
          style={{
            fontSize: '48px',
            fontWeight: 800,
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6, #a78bfa)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            marginBottom: '16px',
            lineHeight: 1.2,
          }}
        >
          {t('home.hero_name')}
        </h1>
        <p
          style={{
            fontSize: '24px',
            fontWeight: 600,
            color: 'var(--rp-c-text-1)',
            marginBottom: '12px',
          }}
        >
          {t('home.hero_text')}
        </p>
        <p
          style={{
            fontSize: '16px',
            color: 'var(--rp-c-text-2)',
            marginBottom: '32px',
            maxWidth: '560px',
            margin: '0 auto 32px',
          }}
        >
          {t('home.hero_tagline')}
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <a
            href="/guide/getting-started"
            style={{
              display: 'inline-block',
              padding: '10px 24px',
              borderRadius: '8px',
              background: '#6366f1',
              color: '#fff',
              fontWeight: 600,
              fontSize: '15px',
              textDecoration: 'none',
            }}
          >
            {t('home.hero_cta')}
          </a>
          <a
            href="https://github.com/Mr-wang007s/figma-pilot"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-block',
              padding: '10px 24px',
              borderRadius: '8px',
              border: '1px solid var(--rp-c-divider)',
              color: 'var(--rp-c-text-1)',
              fontWeight: 600,
              fontSize: '15px',
              textDecoration: 'none',
            }}
          >
            {t('home.hero_github')}
          </a>
        </div>
      </div>

      {/* Features */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '24px',
        }}
      >
        <FeatureCard
          icon="🎨"
          title={t('home.feature1_title')}
          detail={t('home.feature1_detail')}
        />
        <FeatureCard
          icon="📐"
          title={t('home.feature2_title')}
          detail={t('home.feature2_detail')}
        />
        <FeatureCard
          icon="🎯"
          title={t('home.feature3_title')}
          detail={t('home.feature3_detail')}
        />
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, detail }: { icon: string; title: string; detail: string }) {
  return (
    <div
      style={{
        padding: '24px',
        borderRadius: '12px',
        border: '1px solid var(--rp-c-divider)',
        background: 'var(--rp-c-bg)',
      }}
    >
      <div style={{ fontSize: '32px', marginBottom: '12px' }}>{icon}</div>
      <h3
        style={{
          fontSize: '18px',
          fontWeight: 600,
          color: 'var(--rp-c-text-1)',
          marginBottom: '8px',
        }}
      >
        {title}
      </h3>
      <p style={{ fontSize: '14px', color: 'var(--rp-c-text-2)', lineHeight: 1.6 }}>
        {detail}
      </p>
    </div>
  );
}
