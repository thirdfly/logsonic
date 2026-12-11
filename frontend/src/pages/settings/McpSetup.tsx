import { ExternalLink, Terminal } from 'lucide-react';
import { FC } from 'react';

import { SettingsLayout } from './SettingsLayout';

import { CopyBlock } from '@/components/settings/CopyBlock';
import { useT } from '@/lib/i18n';

const serverOrigin = import.meta.env.DEV
  ? 'http://localhost:8080'
  : window.location.origin;

const GITHUB_URL = 'https://github.com/logsonic/logsonic';
const GITHUB_MCP_URL = `${GITHUB_URL}/tree/main/mcp`;

const Section: FC<{ title: string; badge?: string; children: React.ReactNode }> = ({ title, badge, children }) => (
  <div style={{ marginBottom: 24 }}>
    <div className="flex items-center" style={{ gap: 8, marginBottom: 10 }}>
      <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--ls-text)', letterSpacing: '-0.01em' }}>
        {title}
      </h3>
      {badge && (
        <span
          style={{
            fontSize: 10,
            fontWeight: 600,
            padding: '1px 6px',
            borderRadius: 4,
            background: 'var(--ls-accent-soft)',
            color: 'var(--ls-accent)',
            border: '1px solid var(--ls-accent-border)',
            letterSpacing: '0.03em',
          }}
        >
          {badge}
        </span>
      )}
    </div>
    {children}
  </div>
);

const httpConfig = JSON.stringify(
  { mcpServers: { logsonic: { url: `${serverOrigin}/mcp` } } },
  null,
  2,
);

const binaryConfig = JSON.stringify(
  {
    mcpServers: {
      logsonic: {
        command: '/path/to/logsonic',
        args: ['mcp'],
        env: { LOGSONIC_URL: serverOrigin },
      },
    },
  },
  null,
  2,
);

const agentInstructions = `You have access to a LogSonic MCP server.
LogSonic is a local log analytics engine — logs are indexed in time-sharded
Bleve indices. Every log line has _timestamp (RFC3339), _src (source name),
_raw (original line), and any fields the Grok parser extracted.

Every LogSonic operation is a tool: you can ingest, analyze and display logs.

Standard workflow for each new question:
1. ping         — confirm server is reachable
2. log_info     — discover available sources and date range
3. ingest_file  — import the logs if they aren't there yet
4. log_facets / query_logs — analyze (constrain by source + time window)
5. ui_show_view — show the result in the LogSonic UI (query, filters,
   columns, time range); ui_add_filter / ui_set_columns fine-tune it

Every ui_* tool returns what the user now sees (ui_get_state reads it).

Full playbook (query syntax, recipes, pitfalls): ${GITHUB_MCP_URL}/blob/main/SKILLS.md`;

const McpSetup: FC = () => {
  const t = useT();
  const configLocation = (
    <div
      style={{
        background: 'var(--ls-bg-2)',
        border: '1px solid var(--ls-border)',
        borderRadius: 'var(--ls-radius)',
        padding: '8px 12px',
        fontSize: 12,
        color: 'var(--ls-text-2)',
      }}
    >
      <strong style={{ color: 'var(--ls-text)' }}>{t('settings.configLocation')}</strong>
      <br />
      macOS: <code className="ls-mono-inline">~/Library/Application Support/Claude/claude_desktop_config.json</code>
      <br />
      Windows: <code className="ls-mono-inline">%APPDATA%\Claude\claude_desktop_config.json</code>
    </div>
  );

  return (
  <SettingsLayout>
    <div style={{ marginBottom: 4 }}>
      <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--ls-text)' }}>
        {t('settings.mcpTitle')}
      </h2>
      <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ls-text-2)' }}>
        {t('settings.mcpDesc')}{' '}
        <a
          href={GITHUB_MCP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center"
          style={{ gap: 3, color: 'var(--ls-accent)', fontSize: 12.5 }}
        >
          {t('settings.viewSource')} <ExternalLink size={11} />
        </a>
      </p>
    </div>

    {/* Option A — HTTP */}
    <div
      style={{
        background: 'var(--ls-panel)',
        border: '1px solid var(--ls-border)',
        borderRadius: 'var(--ls-radius-lg)',
        padding: '16px 20px',
        marginBottom: 16,
      }}
    >
      <Section title={t('settings.optionA')} badge={t('settings.recommended')}>
        <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--ls-text-2)', lineHeight: 1.6 }}>
          {t('settings.optionADesc1')} <code className="ls-mono-inline">/mcp</code>{' '}
          {t('settings.optionADesc2')}
        </p>
        <CopyBlock label="claude_desktop_config.json / mcp.json" value={httpConfig} />
        {configLocation}
      </Section>
    </div>

    {/* Option B — binary stdio */}
    <div
      style={{
        background: 'var(--ls-panel)',
        border: '1px solid var(--ls-border)',
        borderRadius: 'var(--ls-radius-lg)',
        padding: '16px 20px',
        marginBottom: 16,
      }}
    >
      <Section title={t('settings.optionB')} badge={t('settings.fallbackBadge')}>
        <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--ls-text-2)', lineHeight: 1.6 }}>
          {t('settings.optionBDesc1')}{' '}
          <code className="ls-mono-inline">logsonic</code> {t('settings.optionBDesc2')}{' '}
          <code className="ls-mono-inline">which logsonic</code> {t('settings.optionBDesc3')}
        </p>
        <CopyBlock label="claude_desktop_config.json / mcp.json" value={binaryConfig} />
        {configLocation}
      </Section>
    </div>

    {/* Verify */}
    <div
      style={{
        background: 'var(--ls-panel)',
        border: '1px solid var(--ls-border)',
        borderRadius: 'var(--ls-radius-lg)',
        padding: '16px 20px',
        marginBottom: 16,
      }}
    >
      <Section title={t('settings.verifyTitle')}>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ls-text-2)', lineHeight: 1.6 }}>
          {t('settings.verifyDesc1')}{' '}
          <code className="ls-mono-inline">curl {serverOrigin}/mcp</code>{' '}
          {t('settings.verifyDesc2')}{' '}
          <code className="ls-mono-inline">[logsonic-mcp] connected to LogSonic at {serverOrigin}</code>
          {t('settings.verifyDesc3')}
        </p>
      </Section>
    </div>

    {/* Agent instructions */}
    <div
      style={{
        background: 'var(--ls-panel)',
        border: '1px solid var(--ls-border)',
        borderRadius: 'var(--ls-radius-lg)',
        padding: '16px 20px',
        marginBottom: 20,
      }}
    >
      <Section title={t('settings.instructionsTitle')}>
        <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--ls-text-2)', lineHeight: 1.6 }}>
          {t('settings.instructionsDesc')}{' '}
          <a href={`${GITHUB_MCP_URL}/blob/main/SKILLS.md`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ls-accent)' }}>
            mcp/SKILLS.md
          </a>.
        </p>
        <CopyBlock label={t('settings.instructionsLabel')} value={agentInstructions} />
      </Section>
    </div>

    <div className="flex items-center" style={{ gap: 8 }}>
      <Terminal size={13} style={{ color: 'var(--ls-text-3)' }} />
      <span style={{ fontSize: 12, color: 'var(--ls-text-3)' }}>
        {t('settings.mcpFooter')}
      </span>
    </div>
  </SettingsLayout>
  );
};

export default McpSetup;
