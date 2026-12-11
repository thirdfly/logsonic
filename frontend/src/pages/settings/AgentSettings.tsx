import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Loader2,
  RefreshCw,
  TriangleAlert,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { FC, useCallback, useEffect, useRef, useState } from 'react';

import { SettingsLayout } from './SettingsLayout';

import { CopyableValue } from '@/components/settings/CopyableValue';
import { CopyBlock } from '@/components/settings/CopyBlock';
import {
  settingsCard,
  settingsLabel,
  settingsNote,
  settingsRow,
} from '@/components/settings/styles';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useToast } from '@/components/ui/use-toast';
import {
  AGENT_PROFILES,
  AGENT_PROVIDERS,
  MIN_CONTEXT_TOKENS,
  bigContextCommands,
  editCommand,
  endpointAdvice,
  endpointHost,
  fetchAgentDetect,
  fetchAgentMCP,
  fetchAgentModels,
  fetchAgentSettings,
  formatTokens,
  modelFacts,
  parseContextTokens,
  pathOS,
  providerInfo,
  saveAgentSettings,
  swapEndpointFormat,
  testAgentEndpoint,
  validAgentEndpoint,
  type AgentDetectedEndpoint,
  type AgentMCPStatus,
  type AgentModelList,
  type AgentModelOption,
  type AgentProfileSetting,
  type AgentReasoningSetting,
  AGENT_REASONING,
  type AgentProvider,
  type AgentSettings as AgentSettingsData,
  type AgentSettingsUpdate,
  type AgentTestResult,
  type PathOS,
} from '@/lib/agent-settings';
import { fetchAgentStatus, type AgentStatus } from '@/lib/agent-stream';
import { useT } from '@/lib/i18n';
import { isNativeShell, revealStoragePath } from '@/lib/native';

const card = settingsCard;
const rowStyle = settingsRow;
const label = settingsLabel;
const note = settingsNote;

const MCP_DOCS_URL = 'https://github.com/logsonic/logsonic#use-other-mcp-servers-from-the-agent';

const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-5';

const isLoopbackHost = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

const MCP_EXAMPLE = JSON.stringify(
  {
    mcpServers: {
      notes: {
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-filesystem', '/path/to/runbooks'],
        tools: ['read_text_file', 'list_directory', 'search_files'],
      },
      tickets: {
        type: 'http',
        url: 'https://mcp.example.com/mcp',
        headers: { Authorization: 'Bearer <token>' },
      },
    },
  },
  null,
  2
);

const EDIT_SHELL: Record<PathOS, string> = {
  windows: ' (PowerShell)',
  mac: ' (Terminal)',
  unix: ' (shell)',
};

const STYLE_LABEL: Record<AgentModelList['style'], string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI-style',
  ollama: 'Ollama',
};

const envNote = (name: string, t: (key: string, vars?: Record<string, string | number>) => string) =>
  t('settings.envSetBy', { name });

/** One line of what a local server reported about a model, or null. */
const FactsLine: FC<{ model: AgentModelOption | undefined }> = ({ model }) => {
  const t = useT();
  const facts = modelFacts(model);
  if (!facts) return null;
  return (
    <span className="inline-flex flex-wrap items-center" style={{ gap: 8 }}>
      {facts.tools !== undefined && (
        <span style={{ color: facts.tools ? 'var(--ls-ok)' : 'var(--ls-err)' }}>
          {facts.tools ? t('settings.supportsTools') : t('settings.noToolSupport')}
        </span>
      )}
      {facts.contextWindow !== undefined && (
        <span style={{ color: facts.smallWindow ? 'var(--ls-warn)' : undefined }}>
          {t('settings.tokenWindow', { tokens: formatTokens(facts.contextWindow) })}
        </span>
      )}
    </span>
  );
};

const keySourceLine = (
  s: AgentSettingsData,
  endpoint: string,
  t: (key: string, vars?: Record<string, string | number>) => string
): string => {
  switch (s.api_key.source) {
    case 'env':
      return t('settings.keyFromEnv');
    case 'saved':
      return t('settings.keySaved', { hint: s.api_key.saved_hint ?? '' });
    case 'anthropic_env':
      return t('settings.keyFromAnthropicEnv');
    case 'openai_env':
      return t('settings.keyFromOpenaiEnv');
    default:
      return endpointHost(endpoint) === 'api.anthropic.com'
        ? t('settings.keyMissingClaude')
        : endpointHost(endpoint) === 'api.openai.com'
          ? t('settings.keyMissingOpenai')
          : t('settings.keyMissingLocal');
  }
};

/**
 * Settings > Agent: the API format (Anthropic or OpenAI compatible), endpoint,
 * model and API key (saved to <storage>/agent.json, readable only by the
 * user; the key is shown only on LogSonic's own page), and how to add MCP
 * servers. MCP servers are edited in mcp.json on disk on purpose: there is
 * no write API, so no web page or log line can make LogSonic start a program.
 */
const AgentSettings: FC = () => {
  const { toast } = useToast();
  const t = useT();
  const [settings, setSettings] = useState<AgentSettingsData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [provider, setProvider] = useState<AgentProvider>('anthropic');
  const [endpoint, setEndpoint] = useState('');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    result?: AgentTestResult;
    error?: string;
  } | null>(null);
  const [mcp, setMcp] = useState<AgentMCPStatus | null>(null);
  const [mcpError, setMcpError] = useState<string | null>(null);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [models, setModels] = useState<AgentModelList | null>(null);
  const [modelsFor, setModelsFor] = useState('');
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detected, setDetected] = useState<AgentDetectedEndpoint[] | null>(null);
  const [detecting, setDetecting] = useState(true);
  const [profile, setProfile] = useState<AgentProfileSetting>('auto');
  const [reasoning, setReasoning] = useState<AgentReasoningSetting>('default');
  const [contextText, setContextText] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const detectRequest = useRef<AbortController | null>(null);
  const modelsRequest = useRef<AbortController | null>(null);
  const testRequest = useRef<AbortController | null>(null);

  const apply = (s: AgentSettingsData) => {
    setSettings(s);
    setProvider(s.provider?.value ?? 'anthropic');
    setEndpoint(s.proxy_url.value);
    setModel(s.model.value);
    setApiKey(s.api_key.revealable ? (s.api_key.saved_value ?? '') : '');
    setProfile(s.profile ?? 'auto');
    setReasoning(s.reasoning ?? 'default');
    if (s.reasoning_source === 'env' || s.reasoning === 'off') setAdvancedOpen(true);
    setContextText(s.context_tokens ? String(s.context_tokens) : '');
    if (s.profile_source === 'env' || s.context_source === 'env') setAdvancedOpen(true);
    else if ((s.profile && s.profile !== 'auto') || s.context_tokens) setAdvancedOpen(true);
  };

  const check = useCallback(async () => {
    setChecking(true);
    try {
      setStatus(await fetchAgentStatus());
    } catch (err) {
      setStatus({ available: false, reason: err instanceof Error ? err.message : String(err) });
    } finally {
      setChecking(false);
    }
  }, []);

  const detect = useCallback(async () => {
    detectRequest.current?.abort();
    const controller = new AbortController();
    detectRequest.current = controller;
    setDetecting(true);
    const found = await fetchAgentDetect(controller.signal);
    if (controller.signal.aborted) return;
    setDetected(found);
    setDetecting(false);
  }, []);

  const loadMcp = useCallback(async () => {
    setMcpLoading(true);
    try {
      setMcp(await fetchAgentMCP());
      setMcpError(null);
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : String(err));
    } finally {
      setMcpLoading(false);
    }
  }, []);

  // Lists the endpoint's models. fill puts the first one in an empty Model
  // field (the refresh button); the automatic fetch only offers the list.
  const loadModels = useCallback(
    async (format: AgentProvider, url: string, key: string, fill: boolean) => {
      modelsRequest.current?.abort();
      const controller = new AbortController();
      modelsRequest.current = controller;
      setModelsLoading(true);
      setModelsError(null);
      try {
        const list = await fetchAgentModels(
          {
            provider: format,
            proxy_url: url.trim(),
            ...(key.trim() ? { api_key: key.trim() } : {}),
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        setModels(list);
        setModelsFor(url.trim());
        if (fill && list.models.length > 0) {
          setModel((current) => (current.trim() ? current : list.models[0].id));
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setModels(null);
        setModelsFor(url.trim());
        setModelsError(err instanceof Error ? err.message : String(err));
      } finally {
        if (modelsRequest.current === controller) setModelsLoading(false);
      }
    },
    []
  );

  const load = useCallback(async () => {
    try {
      apply(await fetchAgentSettings());
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void load();
    void check();
    void loadMcp();
    void detect();
  }, [load, check, loadMcp, detect]);

  const loaded = settings !== null;
  const endpointValid = validAgentEndpoint(endpoint, provider);
  // The key sent with a model list request. The saved key shown in the field
  // is left out, so the server sends it only to the host it belongs to; the
  // list is fetched while the user types, and a half-typed URL must not
  // receive it.
  const listKey =
    settings?.api_key.revealable && apiKey.trim() === (settings.api_key.saved_value ?? '')
      ? ''
      : apiKey;
  // Fetch the model list once the endpoint (or a newly typed key) looks
  // complete, after a pause in typing.
  useEffect(() => {
    if (!loaded || !endpointValid) return;
    const timer = setTimeout(() => void loadModels(provider, endpoint, listKey, false), 600);
    return () => clearTimeout(timer);
  }, [loaded, provider, endpoint, listKey, endpointValid, loadModels]);
  useEffect(
    () => () => {
      modelsRequest.current?.abort();
      testRequest.current?.abort();
      detectRequest.current?.abort();
    },
    []
  );
  // A test result describes the fields it was run with; editing any of them
  // makes it stale.
  useEffect(() => {
    testRequest.current?.abort();
    setTestResult(null);
    setTesting(false);
  }, [provider, endpoint, model, apiKey]);

  const listed = models && modelsFor === endpoint.trim() ? models : null;
  const listedError = modelsError && modelsFor === endpoint.trim() ? modelsError : null;
  const modelListed = !listed || listed.models.some((m) => m.id === model.trim());

  const providerFromEnv = settings?.provider?.source === 'env';
  const urlFromEnv = settings?.proxy_url.source === 'env';
  const modelFromEnv = settings?.model.source === 'env';
  const keyFromEnv = settings?.api_key.source === 'env';
  const keyRevealable = settings?.api_key.revealable === true;
  const savedKey = keyRevealable ? (settings?.api_key.saved_value ?? '') : '';
  const savedHost = settings?.api_key.saved_host ?? '';
  const profileFromEnv = settings?.profile_source === 'env';
  const contextFromEnv = settings?.context_source === 'env';
  const reasoningFromEnv = settings?.reasoning_source === 'env';
  // Prompt size and context window exist only on a server that knows them.
  const hasAdvanced = settings?.profile !== undefined || settings?.context_tokens !== undefined;
  const contextTokens = parseContextTokens(contextText);
  const host = endpointHost(endpoint);
  const selectedModel =
    listed?.models.find((m) => m.id === model.trim()) ??
    detected?.find((e) => e.url === endpoint.trim())?.models.find((m) => m.id === model.trim());
  const selectedFacts = modelFacts(selectedModel);
  const bigCtx = selectedFacts?.smallWindow
    ? bigContextCommands(model, pathOS(settings?.path ?? ''))
    : null;
  const info = providerInfo(provider);
  const advice = endpointAdvice(endpoint, provider);

  // The key part of a save. A key shown in the field and kept while the
  // endpoint moves to another host is sent again, so the server binds it to
  // the new host instead of silently dropping it.
  const keyUpdate = (): AgentSettingsUpdate => {
    if (!settings || keyFromEnv) return {};
    const typed = apiKey.trim();
    if (!keyRevealable) return typed ? { api_key: typed } : {};
    if (typed === savedKey) {
      return savedKey && savedHost !== host && validAgentEndpoint(endpoint, provider)
        ? { api_key: savedKey }
        : {};
    }
    if (!typed) return settings.api_key.saved ? { clear_api_key: true } : {};
    return { api_key: typed };
  };

  const buildUpdate = (): AgentSettingsUpdate => {
    if (!settings) return {};
    const update: AgentSettingsUpdate = {};
    const providerChanged = !providerFromEnv && provider !== settings.provider.value;
    if (providerChanged) update.provider = provider;
    // The server checks the endpoint against the format, so a format change
    // always carries the endpoint with it.
    if (!urlFromEnv && (providerChanged || endpoint.trim() !== settings.proxy_url.value))
      update.proxy_url = endpoint.trim();
    if (!modelFromEnv && model.trim() !== settings.model.value) update.model = model.trim();
    if (hasAdvanced) {
      if (!profileFromEnv && profile !== (settings.profile ?? 'auto')) update.profile = profile;
      if (
        settings.reasoning !== undefined &&
        !reasoningFromEnv &&
        reasoning !== (settings.reasoning ?? 'default')
      )
        update.reasoning = reasoning;
      if (
        !contextFromEnv &&
        contextTokens !== null &&
        contextTokens !== (settings.context_tokens ?? 0)
      )
        update.context_tokens = contextTokens;
    }
    return { ...update, ...keyUpdate() };
  };
  const changed = settings !== null && Object.keys(buildUpdate()).length > 0;
  const contextInvalid = contextTokens === null && !contextFromEnv;
  const testedOk = !!testResult?.result;

  const save = async (update: AgentSettingsUpdate, title: string) => {
    setSaving(true);
    setJustSaved(false);
    try {
      apply(await saveAgentSettings(update));
      setJustSaved(true);
      toast({ title });
      await check();
    } catch (err) {
      toast({
        title: t('settings.saveErrorToast'),
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    if (!settings || contextInvalid) return;
    void save(buildUpdate(), t('settings.savedToast'));
  };

  const runTest = async () => {
    testRequest.current?.abort();
    const controller = new AbortController();
    testRequest.current = controller;
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testAgentEndpoint(
        {
          provider,
          proxy_url: endpoint.trim(),
          model: model.trim(),
          ...(apiKey.trim() && !keyFromEnv ? { api_key: apiKey.trim() } : {}),
        },
        controller.signal
      );
      if (!controller.signal.aborted) setTestResult({ result });
    } catch (err) {
      if (!controller.signal.aborted)
        setTestResult({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (testRequest.current === controller) setTesting(false);
    }
  };

  // Switching format keeps the host when it can (…/v1/messages ↔
  // …/v1/chat/completions), so a saved key stays bound to it.
  const switchProvider = (next: AgentProvider) => {
    if (next === provider) return;
    const swapped = swapEndpointFormat(endpoint, next);
    const trimmed = endpoint.trim();
    const isExample = providerInfo(provider).examples.some((e) => e.url === trimmed);
    if (swapped) setEndpoint(swapped);
    else if (!trimmed || isExample) setEndpoint(providerInfo(next).examples[0].url);
    if (!modelFromEnv) {
      if (next === 'openai' && model.trim().startsWith('claude-')) setModel('');
      if (next === 'anthropic' && !model.trim()) setModel(DEFAULT_ANTHROPIC_MODEL);
    }
    setProvider(next);
  };

  const chooseDetected = (e: AgentDetectedEndpoint, m: AgentModelOption) => {
    setProvider(e.provider);
    setEndpoint(e.url);
    setModel(m.id);
  };
  const detectLocked = providerFromEnv || urlFromEnv || modelFromEnv;

  const reveal = () => {
    if (!revealStoragePath()) {
      toast({
        title: t('settings.revealAppOnly'),
        description: t('settings.copyInstead'),
      });
    }
  };

  const mcpPath = settings?.mcp_config || mcp?.config || '';
  const disabled = settings === null || saving;

  return (
    <SettingsLayout>
      <div style={{ marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--ls-text)' }}>
          {t('settings.agentTitle')}
        </h2>
        <p style={{ margin: '4px 0 14px', fontSize: 12.5, color: 'var(--ls-text-2)' }}>
          {t('settings.agentDesc')}
        </p>
      </div>

      {(loadError || settings?.error) && (
        <p style={{ ...note, color: 'var(--ls-err)', marginBottom: 14 }}>
          {loadError ??
            t('settings.loadErrorSuffix', { error: settings?.error ?? '' })}{' '}
          {loadError && (
            <button type="button" className="underline" onClick={() => void load()}>
              {t('settings.tryAgain')}
            </button>
          )}
        </p>
      )}

      {/* Model endpoint */}
      <div style={card} data-testid="agent-model">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (changed && !saving && !contextInvalid) submit();
          }}
        >
          <div className="flex items-center justify-between" style={rowStyle(true)}>
            <span style={label}>{t('settings.connection')}</span>
            <span className="flex items-center" style={{ ...note, gap: 6 }} role="status">
              {checking ? (
                <Loader2 size={13} className="animate-spin" />
              ) : status?.available ? (
                <CheckCircle2 size={13} style={{ color: 'var(--ls-ok)' }} />
              ) : status ? (
                <XCircle size={13} style={{ color: 'var(--ls-err)' }} />
              ) : null}
              {checking
                ? t('settings.checking')
                : status?.available
                  ? t('settings.connectedTo', { model: status.model })
                  : status?.reason || status?.error || ''}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={t('settings.recheckAria')}
                title={t('settings.recheckTitle')}
                onClick={() => void check()}
                disabled={checking}
              >
                <RefreshCw size={13} />
              </Button>
            </span>
          </div>

          {detected !== null || detecting ? (
            <div style={rowStyle(false)} data-testid="agent-local-setup">
              <div className="flex items-center justify-between" style={{ gap: 8 }}>
                <span style={label} id="agent-local-label">
                  {t('settings.useLocalModel')}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t('settings.detectAgainAria')}
                  title={t('settings.detectAgainTitle')}
                  onClick={() => void detect()}
                  disabled={detecting}
                >
                  <RefreshCw size={13} className={detecting ? 'animate-spin' : undefined} />
                </Button>
              </div>
              {detecting && !detected ? (
                <div style={{ ...note, marginTop: 6 }}>{t('settings.detecting')}</div>
              ) : detected && detected.length > 0 ? (
                <div aria-labelledby="agent-local-label">
                  {detected.map((e) => (
                    <div key={e.url} style={{ marginTop: 8 }}>
                      <div style={note}>
                        {t('settings.detectRunningAt', { name: e.name })}{' '}
                        <span className="ls-mono-inline">{endpointHost(e.url)}</span>
                        {t('settings.detectRunningEnd')}
                        {e.models.length === 0 && t('settings.noModelsYet')}
                      </div>
                      <ul style={{ margin: '4px 0 0', padding: 0, listStyle: 'none' }}>
                        {e.models.map((m) => {
                          const selected =
                            endpoint.trim() === e.url &&
                            model.trim() === m.id &&
                            provider === e.provider;
                          return (
                            <li
                              key={m.id}
                              className="flex items-center justify-between"
                              style={{ gap: 8, padding: '4px 0', fontSize: 12.5 }}
                            >
                              <span style={{ minWidth: 0 }}>
                                <span
                                  style={{
                                    fontFamily: 'var(--ls-font-mono)',
                                    wordBreak: 'break-all',
                                  }}
                                >
                                  {m.id}
                                </span>{' '}
                                <span style={note}>
                                  <FactsLine model={m} />
                                </span>
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                aria-label={t('settings.useModelAria', { model: m.id })}
                                disabled={disabled || detectLocked || selected}
                                title={
                                  detectLocked
                                    ? t('settings.envSetsConnection')
                                    : t('settings.fillModelFor', { model: m.id })
                                }
                                onClick={() => chooseDetected(e, m)}
                              >
                                {selected ? t('settings.selected') : t('settings.useThis')}
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                  <div style={{ ...note, marginTop: 6 }}>
                    {t('settings.detectHint')}
                  </div>
                </div>
              ) : (
                <div style={{ ...note, marginTop: 6 }} data-testid="agent-local-none">
                  {t('settings.noLocalServerStart')}{' '}
                  <span className="ls-mono-inline">ollama pull lfm3:1.7b</span>
                  {t('settings.noLocalServerEnd')}
                  <br />
                  {t('settings.noLocalServerThen')}
                </div>
              )}
            </div>
          ) : null}

          <div style={rowStyle(false)}>
            <span style={label} id="agent-format-label">
              {t('settings.apiFormat')}
            </span>
            <div
              className="flex"
              role="radiogroup"
              aria-labelledby="agent-format-label"
              style={{ gap: 6, marginTop: 8 }}
            >
              {AGENT_PROVIDERS.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  size="sm"
                  role="radio"
                  aria-checked={provider === p.id}
                  variant={provider === p.id ? 'default' : 'outline'}
                  disabled={disabled || providerFromEnv}
                  onClick={() => switchProvider(p.id)}
                >
                  {p.name}
                </Button>
              ))}
            </div>
            <div style={{ ...note, marginTop: 6 }}>
              {providerFromEnv
                ? envNote('LOGSONIC_AGENT_PROVIDER', t)
                : provider === 'anthropic'
                  ? t('settings.formatAnthropicHint')
                  : t('settings.formatOpenaiHint')}
            </div>
          </div>

          <div style={rowStyle(false)}>
            <label htmlFor="agent-endpoint" style={label}>
              {t('settings.endpointUrl')}
            </label>
            <Input
              id="agent-endpoint"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              disabled={disabled || urlFromEnv}
              spellCheck={false}
              placeholder={info.examples[0].url}
              style={{ marginTop: 8, fontFamily: 'var(--ls-font-mono)', fontSize: 12.5 }}
            />
            <div style={{ ...note, marginTop: 6 }} data-testid="agent-endpoint-hint">
              {urlFromEnv ? (
                envNote('LOGSONIC_AGENT_PROXY_URL', t)
              ) : (
                <>
                  {advice && (
                    <div style={{ color: 'var(--ls-warn)', marginBottom: 4 }}>
                      {advice.problem}
                      {advice.suggestion && (
                        <>
                          {' '}
                          <button
                            type="button"
                            className="underline"
                            style={{ color: 'var(--ls-accent-text)' }}
                            onClick={() => setEndpoint(advice.suggestion as string)}
                          >
                            {t('settings.useEndpoint', { url: advice.suggestion })}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {t('settings.urlMustEndIn')}{' '}
                  <span className="ls-mono-inline">{info.suffix}</span>
                  {t('settings.urlMustEndAfter')}{' '}
                  {info.examples.map((e, i) => (
                    <span key={e.url}>
                      {i > 0 && ', '}
                      <button
                        type="button"
                        className="underline"
                        style={{ color: 'var(--ls-accent-text)' }}
                        disabled={disabled}
                        title={t('settings.useEndpoint', { url: e.url })}
                        onClick={() => setEndpoint(e.url)}
                      >
                        <span className="ls-mono-inline">{e.url}</span>
                      </button>{' '}
                      ({e.label})
                    </span>
                  ))}
                  {t('settings.urlPlainHttp')}
                </>
              )}
            </div>
          </div>

          <div style={rowStyle(false)}>
            <label htmlFor="agent-model" style={label}>
              {t('settings.model')}
            </label>
            <div className="flex items-center" style={{ gap: 6, marginTop: 8 }}>
              <Input
                id="agent-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                disabled={disabled || modelFromEnv}
                spellCheck={false}
                placeholder={
                  provider === 'anthropic'
                    ? DEFAULT_ANTHROPIC_MODEL
                    : t('settings.modelPlaceholderOpenai')
                }
                style={{ flex: 1 }}
              />
              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t('settings.fetchModelsAria')}
                    title={
                      endpointValid
                        ? t('settings.fetchModelsTitle')
                        : t('settings.fetchModelsBlockedTitle')
                    }
                    disabled={disabled || modelFromEnv || !endpointValid}
                    onClick={() => void loadModels(provider, endpoint, listKey, true)}
                  >
                    <RefreshCw className={modelsLoading ? 'animate-spin' : undefined} />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-[380px] p-0">
                  {listed && listed.models.length > 0 ? (
                    <Command>
                      <CommandInput placeholder={t('settings.searchModels')} className="h-9" />
                      <CommandList>
                        <CommandEmpty>{t('settings.noModelMatches')}</CommandEmpty>
                        <CommandGroup className="max-h-[300px] overflow-auto">
                          {listed.models.map((m) => (
                            <CommandItem
                              key={m.id}
                              value={`${m.id} ${m.name ?? ''}`}
                              onSelect={() => {
                                setModel(m.id);
                                setPickerOpen(false);
                              }}
                            >
                              <Check
                                size={13}
                                style={{ opacity: m.id === model.trim() ? 1 : 0, flexShrink: 0 }}
                              />
                              <span style={{ fontFamily: 'var(--ls-font-mono)', fontSize: 12 }}>
                                {m.id}
                              </span>
                              {m.name && m.name !== m.id && (
                                <span style={{ ...note, marginLeft: 'auto' }}>{m.name}</span>
                              )}
                              {modelFacts(m) && (
                                <span style={{ ...note, marginLeft: 'auto' }}>
                                  <FactsLine model={m} />
                                </span>
                              )}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  ) : (
                    <div style={{ ...note, padding: 12 }}>
                      {modelsLoading
                        ? t('settings.fetchingModels')
                        : listedError
                          ? listedError
                          : listed
                            ? t('settings.endpointNoModels')
                            : t('settings.noModelListYet')}
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>
            <div style={{ ...note, marginTop: 6 }} data-testid="agent-models-note">
              {modelFromEnv ? (
                envNote('LOGSONIC_AGENT_MODEL', t)
              ) : modelsLoading ? (
                t('settings.fetchingFrom', { host })
              ) : listedError ? (
                <span style={{ color: 'var(--ls-warn)' }}>{listedError}</span>
              ) : listed ? (
                <>
                  {listed.models.length === 1
                    ? t('settings.modelsFromOne', {
                        count: listed.models.length,
                        host,
                        style: STYLE_LABEL[listed.style],
                      })
                    : t('settings.modelsFromMany', {
                        count: listed.models.length,
                        host,
                        style: STYLE_LABEL[listed.style],
                      })}
                  {!modelListed && model.trim() !== '' && (
                    <div style={{ color: 'var(--ls-warn)', marginTop: 4 }}>
                      {t('settings.modelNotListed', { model: model.trim() })}
                    </div>
                  )}
                </>
              ) : provider === 'anthropic' ? (
                t('settings.modelHintAnthropic')
              ) : (
                t('settings.modelHintOpenai')
              )}
            </div>
          </div>

          {selectedFacts && (
            <div
              style={{ ...rowStyle(false), paddingTop: 0 }}
              data-testid="agent-model-facts"
              role="status"
            >
              <div style={{ ...note, marginTop: 0 }}>
                <FactsLine model={selectedModel} />
              </div>
              {selectedFacts.tools === false && (
                <div
                  className="flex items-start"
                  style={{ ...note, gap: 6, marginTop: 6, color: 'var(--ls-err)' }}
                >
                  <TriangleAlert size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {t('settings.noToolsWarning', { model: model.trim() })}
                  </span>
                </div>
              )}
              {selectedFacts.smallWindow && (
                <div
                  className="flex items-start"
                  style={{ ...note, gap: 6, marginTop: 6, color: 'var(--ls-warn)' }}
                >
                  <TriangleAlert size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    {t('settings.smallWindowWarning', {
                      tokens: formatTokens(MIN_CONTEXT_TOKENS),
                    })}
                    {bigCtx
                      ? t('settings.smallWindowCopyCmds', { name: bigCtx.name })
                      : t('settings.smallWindowNoCmds')}
                  </span>
                </div>
              )}
              {bigCtx && (
                <div style={{ marginTop: 8 }}>
                  <CopyBlock
                    label={`${t('settings.createModelCopy', { name: bigCtx.name })}${EDIT_SHELL[pathOS(settings?.path ?? '')]}`}
                    value={bigCtx.command}
                  />
                </div>
              )}
            </div>
          )}

          <div style={rowStyle(false)}>
            <label htmlFor="agent-key" style={label}>
              {t('settings.apiKey')}
            </label>
            <div className="flex items-center" style={{ gap: 6, marginTop: 8 }}>
              <Input
                id="agent-key"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                disabled={disabled || keyFromEnv}
                placeholder={
                  keyFromEnv
                    ? t('settings.keyPlaceholderEnv')
                    : settings?.api_key.saved && !keyRevealable
                      ? t('settings.keyPlaceholderSaved', {
                          hint: settings.api_key.saved_hint ?? '',
                          host: savedHost,
                        })
                      : isLoopbackHost(host)
                        ? t('settings.keyPlaceholderLocal')
                        : t('settings.keyPlaceholderPaste')
                }
                style={{ flex: 1, fontFamily: 'var(--ls-font-mono)', fontSize: 12.5 }}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={showKey ? t('settings.hideKeyAria') : t('settings.showKeyAria')}
                title={showKey ? t('settings.hideKeyTitle') : t('settings.showKeyTitle')}
                aria-pressed={showKey}
                disabled={disabled || keyFromEnv || !apiKey}
                onClick={() => setShowKey((v) => !v)}
              >
                {showKey ? <EyeOff /> : <Eye />}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t('settings.clearKeyAria')}
                title={t('settings.clearKeyTitle')}
                disabled={disabled || keyFromEnv || !apiKey}
                onClick={() => setApiKey('')}
              >
                <X />
              </Button>
            </div>
            <div style={{ ...note, marginTop: 6 }}>
              {settings &&
                (keyFromEnv
                  ? envNote('LOGSONIC_AGENT_PROXY_KEY', t)
                  : keySourceLine(settings, endpoint, t))}
              {keyRevealable &&
                savedKey &&
                apiKey.trim() === savedKey &&
                savedHost &&
                savedHost !== host &&
                host && (
                  <div style={{ color: 'var(--ls-warn)', marginTop: 4 }}>
                    {t('settings.keyRebindWarning', { savedHost, host })}
                  </div>
                )}
              {!keyRevealable && settings?.api_key.saved && savedHost !== host && !keyFromEnv && (
                <div style={{ color: 'var(--ls-warn)', marginTop: 4 }}>
                  {t('settings.keyNotSentWarning', {
                    savedHost,
                    host: host || t('settings.thisEndpoint'),
                  })}
                </div>
              )}
              <div style={{ marginTop: 4 }}>
                {keyRevealable || !settings?.api_key.saved
                  ? t('settings.keyStoredLocal')
                  : t('settings.keyStoredHidden')}{' '}
                {settings?.api_key.saved && !keyFromEnv && !keyRevealable && (
                  <button
                    type="button"
                    className="underline"
                    disabled={saving}
                    onClick={() => void save({ clear_api_key: true }, t('settings.keyRemovedToast'))}
                    style={{ color: 'var(--ls-accent-text)' }}
                  >
                    {t('settings.removeSavedKey')}
                  </button>
                )}
              </div>
            </div>
          </div>

          {hasAdvanced && (
            <div style={rowStyle(false)} data-testid="agent-advanced">
              <button
                type="button"
                className="inline-flex items-center"
                style={{ gap: 4, ...label, background: 'none', border: 'none', padding: 0 }}
                aria-expanded={advancedOpen}
                aria-controls="agent-advanced-body"
                onClick={() => setAdvancedOpen((v) => !v)}
              >
                {advancedOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                {t('settings.advanced')}
              </button>
              {advancedOpen && (
                <div id="agent-advanced-body">
                  <div style={{ marginTop: 10 }}>
                    <span style={label} id="agent-profile-label">
                      {t('settings.promptSize')}
                    </span>
                    <div
                      className="flex"
                      role="radiogroup"
                      aria-labelledby="agent-profile-label"
                      style={{ gap: 6, marginTop: 8 }}
                    >
                      {AGENT_PROFILES.map((p) => (
                        <Button
                          key={p.id}
                          type="button"
                          size="sm"
                          role="radio"
                          aria-checked={profile === p.id}
                          variant={profile === p.id ? 'default' : 'outline'}
                          disabled={disabled || profileFromEnv}
                          onClick={() => setProfile(p.id)}
                        >
                          {p.name}
                        </Button>
                      ))}
                    </div>
                    <div style={{ ...note, marginTop: 6 }} data-testid="agent-profile-help">
                      {profileFromEnv
                        ? envNote('LOGSONIC_AGENT_PROFILE', t)
                        : AGENT_PROFILES.find((p) => p.id === profile)?.help}
                      {status?.available && (status as { profile?: string }).profile && (
                        <>
                          {' '}
                          {t('settings.savedConnectionUsing', {
                            profile: (status as { profile?: string }).profile,
                          })}
                        </>
                      )}
                    </div>
                  </div>
                  {settings?.reasoning !== undefined && (
                    <div style={{ marginTop: 14 }}>
                      <span style={label} id="agent-reasoning-label">
                        {t('settings.thinking')}
                      </span>
                      <div
                        className="flex"
                        role="radiogroup"
                        aria-labelledby="agent-reasoning-label"
                        style={{ gap: 6, marginTop: 8 }}
                      >
                        {AGENT_REASONING.map((r) => (
                          <Button
                            key={r.id}
                            type="button"
                            size="sm"
                            role="radio"
                            aria-checked={reasoning === r.id}
                            variant={reasoning === r.id ? 'default' : 'outline'}
                            disabled={disabled || reasoningFromEnv}
                            onClick={() => setReasoning(r.id)}
                          >
                            {r.name}
                          </Button>
                        ))}
                      </div>
                      <div style={{ ...note, marginTop: 6 }} data-testid="agent-reasoning-help">
                        {reasoningFromEnv
                          ? envNote('LOGSONIC_AGENT_REASONING', t)
                          : AGENT_REASONING.find((r) => r.id === reasoning)?.help}
                      </div>
                    </div>
                  )}
                  <div style={{ marginTop: 14 }}>
                    <label htmlFor="agent-context" style={label}>
                      {t('settings.contextWindow')}
                    </label>
                    <Input
                      id="agent-context"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1024}
                      value={contextText}
                      onChange={(e) => setContextText(e.target.value)}
                      disabled={disabled || contextFromEnv}
                      placeholder={t('settings.detectPlaceholder')}
                      aria-invalid={contextInvalid}
                      style={{ marginTop: 8, maxWidth: 200 }}
                    />
                    <div
                      style={{
                        ...note,
                        marginTop: 6,
                        color: contextInvalid ? 'var(--ls-err)' : undefined,
                      }}
                    >
                      {contextFromEnv
                        ? envNote('LOGSONIC_AGENT_CONTEXT', t)
                        : contextInvalid
                          ? t('settings.contextInvalid')
                          : t('settings.contextHint')}
                      {!contextFromEnv &&
                      (status as { context_window?: number } | null)?.context_window ? (
                        <>
                          {' '}
                          {t('settings.savedReports', {
                            tokens: formatTokens(
                              (status as { context_window: number }).context_window
                            ),
                          })}
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={rowStyle(false)}>
            <div className="flex items-center justify-between" style={{ gap: 8 }}>
              <span style={note}>
                {t('settings.savedTo')} <span className="ls-mono-inline">{settings?.path ?? 'agent.json'}</span>
                {t('settings.savedToNote')}
              </span>
              <div className="flex items-center" style={{ gap: 6, flexShrink: 0 }}>
                <Button
                  type="button"
                  size="sm"
                  variant={testedOk && changed ? 'ghost' : 'outline'}
                  disabled={disabled || testing || !endpointValid || !model.trim()}
                  title={
                    !endpointValid
                      ? t('settings.testTitleInvalid', { suffix: info.suffix })
                      : !model.trim()
                        ? t('settings.testTitleNoModel')
                        : t('settings.testTitle')
                  }
                  onClick={() => void runTest()}
                >
                  {testing ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
                  {testing ? t('settings.testing') : t('settings.test')}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!changed || saving || contextInvalid}
                  data-next={testedOk && changed ? 'true' : undefined}
                  style={
                    testedOk && changed
                      ? {
                          boxShadow:
                            '0 0 0 2px var(--ls-bg-1, transparent), 0 0 0 4px var(--ls-accent)',
                        }
                      : undefined
                  }
                >
                  {saving ? t('settings.saving') : t('settings.save')}
                </Button>
              </div>
            </div>
            {justSaved && !changed && (
              <div
                role="status"
                data-testid="agent-saved-note"
                className="flex items-start"
                style={{ ...note, gap: 6, marginTop: 8, color: 'var(--ls-ok)' }}
              >
                <CheckCircle2 size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{t('settings.savedNote')}</span>
              </div>
            )}
            {testResult && (
              <div
                role="status"
                data-testid="agent-test-result"
                className="flex items-start"
                style={{
                  ...note,
                  gap: 6,
                  marginTop: 8,
                  color: testResult.result ? 'var(--ls-ok)' : 'var(--ls-err)',
                }}
              >
                {testResult.result ? (
                  <CheckCircle2 size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <XCircle size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <span style={{ wordBreak: 'break-word' }}>
                  {testResult.result
                    ? `${t('settings.testOk', {
                        model: testResult.result.model,
                        host: testResult.result.host,
                        ms: testResult.result.latency_ms,
                      })}${
                        testResult.result.reply
                          ? t('settings.testOkReply', { reply: testResult.result.reply })
                          : ''
                      }${t('settings.testOkEnd')}${changed ? t('settings.testOkChanged') : ''}`
                    : testResult.error}
                </span>
              </div>
            )}
          </div>
        </form>
      </div>

      {/* MCP servers */}
      <div style={card} data-testid="agent-mcp">
        <div className="flex items-center justify-between" style={rowStyle(true)}>
          <span style={label}>{t('settings.mcpServers')}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void loadMcp()}
            disabled={mcpLoading}
          >
            {mcpLoading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            {t('settings.recheck')}
          </Button>
        </div>
        <div style={{ ...rowStyle(false), ...note }}>
          {t('settings.mcpDesc1')} <span className="ls-mono-inline">mcp.json</span>{' '}
          {t('settings.mcpDesc2')} <span className="ls-mono-inline">mcpServers</span>{' '}
          {t('settings.mcpDesc3')}{' '}
          <a
            href={MCP_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center underline"
            style={{ gap: 3, color: 'var(--ls-accent-text)' }}
          >
            {t('settings.formatReference')} <ExternalLink size={11} />
          </a>
        </div>
        <div className="flex items-center justify-between" style={rowStyle(false)}>
          <span style={label}>{t('settings.configFile')}</span>
          <div className="flex items-center" style={{ gap: 8, minWidth: 0 }}>
            {mcpPath ? (
              <CopyableValue value={mcpPath} maxWidth={420} />
            ) : (
              <span style={note}>…</span>
            )}
            {isNativeShell() && settings?.mcp_config_in_storage && (
              <Button type="button" size="sm" variant="outline" onClick={reveal}>
                <FolderOpen size={13} />
                {t('settings.showInFinder')}
              </Button>
            )}
          </div>
        </div>
        <div style={rowStyle(false)}>
          {mcpPath && (
            <CopyBlock
              label={`${t('settings.mcpStep1')}${EDIT_SHELL[pathOS(mcpPath)]}`}
              value={editCommand(mcpPath)}
            />
          )}
          <CopyBlock label={t('settings.mcpStep2')} value={MCP_EXAMPLE} />
          <div style={note}>
            {t('settings.mcpStep3a')} <span className="ls-mono-inline">tools</span>{' '}
            {t('settings.mcpStep3b')} <span className="ls-mono-inline">"disabled": true</span>{' '}
            {t('settings.mcpStep3c')}
          </div>
        </div>

        <div style={rowStyle(false)} data-testid="agent-mcp-servers">
          {mcpError ? (
            <span style={{ ...note, color: 'var(--ls-err)' }}>{mcpError}</span>
          ) : !mcp ? (
            <span style={note}>{t('common.loading')}</span>
          ) : (
            <>
              {mcp.config_error && (
                <div style={{ ...note, color: 'var(--ls-err)', marginBottom: 6 }}>
                  {mcp.config_error}
                </div>
              )}
              {mcp.skipped && mcp.skipped.length > 0 && (
                <div style={{ ...note, color: 'var(--ls-err)', marginBottom: 6 }}>
                  {t('settings.mcpSkipped', { list: mcp.skipped.join('; ') })}
                </div>
              )}
              {mcp.servers.length === 0 ? (
                <span style={note}>
                  {mcp.config_exists ? t('settings.fileNoServers') : t('settings.noMcpJson')}
                </span>
              ) : (
                <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                  {mcp.servers.map((server) => (
                    <li key={server.name} style={{ padding: '6px 0' }}>
                      <div className="flex items-center" style={{ gap: 6, fontSize: 12.5 }}>
                        {server.disabled ? (
                          <XCircle size={13} style={{ color: 'var(--ls-text-4)' }} />
                        ) : server.connected ? (
                          <CheckCircle2 size={13} style={{ color: 'var(--ls-ok)' }} />
                        ) : (
                          <XCircle size={13} style={{ color: 'var(--ls-err)' }} />
                        )}
                        <strong>{server.name}</strong>
                        <span style={note}>
                          {server.transport} · {server.target}
                          {server.disabled
                            ? t('settings.mcpDisabled')
                            : server.connected
                              ? ` · ${
                                  server.tools.length === 1
                                    ? t('settings.toolCountOne', { count: server.tools.length })
                                    : t('settings.toolCountMany', { count: server.tools.length })
                                }`
                              : ''}
                        </span>
                      </div>
                      {server.error && (
                        <div style={{ ...note, color: 'var(--ls-err)', marginLeft: 19 }}>
                          {server.error}
                        </div>
                      )}
                      {server.connected && server.tools.length > 0 && (
                        <div
                          className="ls-mono-inline"
                          style={{ ...note, marginLeft: 19, wordBreak: 'break-word' }}
                        >
                          {server.tools.join(', ')}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </SettingsLayout>
  );
};

export default AgentSettings;
