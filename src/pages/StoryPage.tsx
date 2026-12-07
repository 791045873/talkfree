import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  ArrowLeft,
  BookOpen,
  ImageIcon,
  KeyRound,
  Keyboard,
  Mic,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { BuiltinScene } from '../data/scenes';
import { BUILTIN_SCENES } from '../data/scenes';
import type { PracticeStage, SessionRecord, StoryScene, StoryThread } from '../types';
import {
  BackendError,
  correctAndReplyStory,
  extractNextScene,
  generateNextScene,
  getAuthStatus,
  getImageJob,
  login,
  transcribeStoryAudio,
  type StoryHistoryMessage,
} from '../lib/backend';
import {
  addSession,
  addStoryScene,
  createStoryThread,
  getStoryMessages,
  getStoryScenes,
  getStoryThread,
  touchStoryThread,
} from '../lib/db';
import { convertToWav } from '../lib/audio';
import { getActiveStoryThread, setActiveStoryThread } from '../lib/storySession';
import { classNames, toDateKey, ttsCacheKey } from '../lib/utils';
import { useSettings } from '../hooks/useSettings';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/PageHeader';
import { ErrorBanner } from '../components/ErrorBanner';
import { EmptyState } from '../components/EmptyState';
import { HoldToTalk } from '../components/HoldToTalk';
import { PracticeChat } from '../components/PracticeChat';
import { DictionaryDrawer } from '../components/DictionaryDrawer';
import { Spinner } from '../components/Spinner';

type AuthState = 'checking' | 'authenticated' | 'locked';
type StoryView = 'loading' | 'select' | 'preview' | 'chat';

const STORY_INTRO =
  '看看这张图片。先描述你看到的内容，再发挥想象，讲一个你自己的故事。';

function errorText(error: unknown): string {
  if (error instanceof BackendError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return '出了点问题，请稍后重试。';
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function absoluteUrl(url: string): string {
  try {
    return new URL(url, window.location.origin).href;
  } catch {
    return url;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function StoryPage() {
  const { settings } = useSettings();
  const toast = useToast();

  const [authState, setAuthState] = useState<AuthState>('checking');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [view, setView] = useState<StoryView>('loading');
  const [selectedScene, setSelectedScene] = useState<BuiltinScene | null>(null);
  const [thread, setThread] = useState<StoryThread | null>(null);
  const [scenes, setScenes] = useState<StoryScene[]>([]);
  const [messages, setMessages] = useState<SessionRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [stage, setStage] = useState<PracticeStage>('idle');
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [freshCreatedAt, setFreshCreatedAt] = useState<number | null>(null);
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');
  const [textDraft, setTextDraft] = useState('');
  const [recording, setRecording] = useState(false);
  const [fullscreenUrl, setFullscreenUrl] = useState<string | null>(null);

  const [nextSceneOpen, setNextSceneOpen] = useState(false);
  const [nextSceneDraft, setNextSceneDraft] = useState('');
  const [nextSceneLoading, setNextSceneLoading] = useState(false);
  const [nextSceneGenerating, setNextSceneGenerating] = useState(false);
  const [nextSceneError, setNextSceneError] = useState<string | null>(null);
  const [nextSceneProgress, setNextSceneProgress] = useState<string | null>(null);

  const restoredRef = useRef(false);
  const mountedRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const voiceLayerRef = useRef<HTMLDivElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const currentScene = scenes[scenes.length - 1];
  const rootScene = scenes[0];
  const userTurnCount = messages.filter((message) => message.userText).length;
  const canGenerateNextScene = Boolean(thread) && userTurnCount >= 2 && stage === 'idle';

  const loadThread = useCallback(async (threadId: string): Promise<boolean> => {
    const [loadedThread, loadedScenes, loadedMessages] = await Promise.all([
      getStoryThread(threadId),
      getStoryScenes(threadId),
      getStoryMessages(threadId),
    ]);
    if (!loadedThread || loadedScenes.length === 0) {
      setActiveStoryThread(null);
      return false;
    }
    setThread(loadedThread);
    setScenes(loadedScenes);
    setMessages(loadedMessages);
    setView('chat');
    return true;
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const authenticated = await getAuthStatus();
        if (!mountedRef.current) return;
        setAuthState(authenticated ? 'authenticated' : 'locked');
      } catch (err) {
        if (!mountedRef.current) return;
        setAuthState('locked');
        setAuthError(errorText(err));
      }
    })();
  }, []);

  useEffect(() => {
    if (authState !== 'authenticated' || restoredRef.current) return;
    restoredRef.current = true;
    void (async () => {
      const activeId = getActiveStoryThread();
      if (activeId) {
        const restored = await loadThread(activeId);
        if (restored) return;
      }
      setView('select');
    })();
  }, [authState, loadThread]);

  const handleLogin = async () => {
    if (!password.trim() || loggingIn) return;
    setLoggingIn(true);
    setAuthError(null);
    try {
      await login(password.trim());
      setPassword('');
      setAuthState('authenticated');
    } catch (err) {
      setAuthError(errorText(err));
    } finally {
      setLoggingIn(false);
    }
  };

  const startStory = async (scene: BuiltinScene) => {
    const now = Date.now();
    const threadId = newId();
    const sceneId = newId();
    try {
      const created = await createStoryThread({
        id: threadId,
        rootSceneId: sceneId,
        title: scene.title_zh,
        createdAt: now,
      });
      const storyScene: StoryScene = {
        id: sceneId,
        threadId,
        source: 'builtin',
        builtinSceneId: scene.id,
        imageUrl: scene.src,
        createdAt: now,
      };
      await addStoryScene(storyScene);
      setActiveStoryThread(threadId);
      setThread(created);
      setScenes([storyScene]);
      setMessages([]);
      setSelectedScene(null);
      setError(null);
      setView('chat');
    } catch (err) {
      setError(errorText(err));
    }
  };

  const backToSelect = () => {
    setActiveStoryThread(null);
    setThread(null);
    setScenes([]);
    setMessages([]);
    setSelectedScene(null);
    setView('select');
    setError(null);
    setNextSceneOpen(false);
  };

  const submitUtterance = useCallback(
    async (userText: string) => {
      if (!thread) return;
      const trimmed = userText.trim();
      if (!trimmed) return;

      const history: StoryHistoryMessage[] = messages.flatMap((message) => [
        { role: 'user' as const, content: message.userText },
        { role: 'assistant' as const, content: message.replyText },
      ]);

      setError(null);
      setPendingUserText(trimmed);
      setStage('thinking');
      try {
        const response = await correctAndReplyStory({ history, utterance: trimmed });
        const createdAt = Date.now();
        const record: Omit<SessionRecord, 'id'> = {
          dateKey: toDateKey(),
          topicId: `story:${thread.id}`,
          topicTitleEn: `Story: ${thread.title}`,
          topicTitleZh: `故事 · ${thread.title}`,
          userText: trimmed,
          corrections: response.corrections,
          optimizedFullSentence: response.optimized_full_sentence,
          replyText: response.reply_text,
          replyTranslationZh: response.reply_translation_zh,
          ttsCacheKey: ttsCacheKey(response.reply_text, settings.voice),
          voice: settings.voice,
          createdAt,
          mode: 'story',
          storyThreadId: thread.id,
          sceneId: currentScene?.id,
        };
        let id: number | undefined;
        try {
          id = await addSession(record);
        } catch {
          toast('这一轮完成了，但本地记录保存失败。', 'error');
        }
        await touchStoryThread(thread.id, createdAt);
        if (!mountedRef.current) return;
        setMessages((previous) => [
          ...previous,
          id === undefined ? record : { ...record, id },
        ]);
        setFreshCreatedAt(createdAt);
      } catch (err) {
        if (mountedRef.current) setError(errorText(err));
      } finally {
        if (mountedRef.current) {
          setPendingUserText(null);
          setStage('idle');
        }
      }
    },
    [currentScene?.id, messages, settings.voice, thread, toast],
  );

  const processRecording = useCallback(
    (blob: Blob) => {
      void (async () => {
        setError(null);
        setStage('transcribing');
        try {
          const wav = await convertToWav(blob);
          const text = await transcribeStoryAudio(wav);
          if (!text) throw new Error('没有听清这次录音，请靠近麦克风再说一次。');
          setPendingUserText(text);
          await submitUtterance(text);
        } catch (err) {
          setError(errorText(err));
          setStage('idle');
          setPendingUserText(null);
        }
      })();
    },
    [submitUtterance],
  );

  const submitText = () => {
    const text = textDraft.trim();
    if (!text || stage !== 'idle') return;
    setTextDraft('');
    if (textareaRef.current) textareaRef.current.style.height = '';
    void submitUtterance(text);
  };

  const handleDraftChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setTextDraft(event.target.value);
    if (error) setError(null);
    const element = event.currentTarget;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 96)}px`;
  };

  const openNextScene = async () => {
    if (!thread || nextSceneLoading) return;
    setNextSceneOpen(true);
    setNextSceneLoading(true);
    setNextSceneError(null);
    setNextSceneDraft('');
    setNextSceneProgress(null);
    try {
      const history: StoryHistoryMessage[] = messages.flatMap((message) => [
        { role: 'user' as const, content: message.userText },
        { role: 'assistant' as const, content: message.replyText },
      ]);
      const result = await extractNextScene({ history });
      if (result.extraction.has_next_event) {
        setNextSceneDraft(result.extraction.next_event_zh || result.extraction.next_event_en || '');
      }
    } catch (err) {
      setNextSceneError(errorText(err));
    } finally {
      setNextSceneLoading(false);
    }
  };

  const generateNextSceneImage = async () => {
    if (!thread || !rootScene || !currentScene || nextSceneGenerating) return;
    const nextEvent = nextSceneDraft.trim();
    if (!nextEvent) {
      setNextSceneError('先写一句下一幕发生什么。');
      return;
    }
    setNextSceneGenerating(true);
    setNextSceneError(null);
    setNextSceneProgress('正在理解你的故事…');
    try {
      const extraction = await extractNextScene({
        history: messages.flatMap((message) => [
          { role: 'user' as const, content: message.userText },
          { role: 'assistant' as const, content: message.replyText },
        ]),
        utterance: nextEvent,
      });
      const nextEventEn =
        extraction.extraction.next_event_en || nextEvent;
      const storySummary = messages
        .filter((message) => message.userText)
        .slice(-6)
        .map((message) => message.userText)
        .join(' ')
        .slice(0, 1600);
      const sceneId = newId();
      const created = await generateNextScene({
        originalImageUrl: absoluteUrl(rootScene.imageUrl),
        latestImageUrl: absoluteUrl(currentScene.imageUrl),
        threadId: thread.id,
        sceneId,
        storySummary,
        nextEventEn,
      });
      setNextSceneProgress('正在画下一幕…');
      let job = await getImageJob(created.jobId);
      const started = Date.now();
      while (job.status === 'pending' || job.status === 'running') {
        if (Date.now() - started > 300_000) {
          throw new Error('图片生成超时了，请稍后重试。');
        }
        if (typeof job.progress === 'number') {
          setNextSceneProgress(`正在画下一幕… ${job.progress}%`);
        }
        await sleep(1800);
        job = await getImageJob(created.jobId);
      }
      if (job.status !== 'done' || !job.image) {
        throw new Error(job.error?.message || '图片生成失败，请重试。');
      }
      const storyScene: StoryScene = {
        id: sceneId,
        threadId: thread.id,
        source: 'generated',
        imageUrl: job.image.url,
        imageKey: job.image.key,
        referenceSceneIds: [rootScene.id, currentScene.id],
        parentSceneId: currentScene.id,
        createdAt: Date.now(),
      };
      await addStoryScene(storyScene);
      await touchStoryThread(thread.id);
      setScenes((previous) => [...previous, storyScene]);
      setNextSceneOpen(false);
      setNextSceneDraft('');
      toast('下一幕准备好了', 'success');
    } catch (err) {
      setNextSceneError(errorText(err));
    } finally {
      setNextSceneGenerating(false);
      setNextSceneProgress(null);
    }
  };

  if (authState === 'checking') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-muted">
        <Spinner className="size-6" />
        <p className="text-sm">正在检查访问口令…</p>
      </div>
    );
  }

  if (authState === 'locked') {
    return (
      <div>
        <PageHeader title="故事模式" subtitle="用一张照片，讲一个你自己的故事" />
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <KeyRound className="size-4 text-brand" />
            输入访问口令
          </div>
          <p className="mt-1 text-[11.5px] leading-5 text-muted">
            这个应用只给自己使用，模型调用由服务端代理。
          </p>
          <input
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (authError) setAuthError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleLogin();
            }}
            placeholder="访问口令"
            autoComplete="current-password"
            className="mt-3 min-h-[46px] w-full rounded-2xl border border-line bg-surface2 px-3.5 text-[14px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
          />
          <button
            type="button"
            onClick={() => void handleLogin()}
            disabled={!password.trim() || loggingIn}
            className="mt-2.5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[14px] font-semibold text-white disabled:opacity-50 dark:text-[#1a1830]"
          >
            {loggingIn ? <Spinner className="size-4" /> : null}
            进入故事模式
          </button>
          {authError && <p className="mt-2 text-[12px] text-rose-500">{authError}</p>}
        </div>
      </div>
    );
  }

  if (view === 'loading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-muted">
        <Spinner className="size-6" />
      </div>
    );
  }

  if (view === 'select') {
    return (
      <div>
        <PageHeader
          title="故事模式"
          subtitle="选一张图片，先描述它，再讲一个你自己的故事"
        />
        <div className="grid grid-cols-2 gap-3">
          {BUILTIN_SCENES.map((scene) => (
            <button
              key={scene.id}
              type="button"
              onClick={() => {
                setSelectedScene(scene);
                setView('preview');
              }}
              className="overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-card transition active:scale-[0.98]"
            >
              <img
                src={scene.src}
                alt={scene.alt_zh}
                loading="lazy"
                className="aspect-[3/2] w-full object-cover"
              />
              <div className="px-3 py-2.5">
                <p className="truncate text-[12.5px] font-semibold text-ink">
                  {scene.title_zh}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (view === 'preview' && selectedScene) {
    return (
      <div>
        <div className="flex items-center gap-2 pb-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setSelectedScene(null);
              setView('select');
            }}
            aria-label="返回选图"
            className="flex size-10 items-center justify-center rounded-full text-ink active:bg-surface2"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="text-[20px] font-semibold text-ink">准备开始</h1>
        </div>
        <button
          type="button"
          onClick={() => setFullscreenUrl(selectedScene.src)}
          className="block w-full overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
        >
          <img
            src={selectedScene.src}
            alt={selectedScene.alt_zh}
            className="aspect-[3/2] w-full object-cover"
          />
        </button>
        <h2 className="mt-3 text-[16px] font-semibold text-ink">{selectedScene.title_zh}</h2>
        <div className="mt-3 rounded-2xl border border-line bg-surface px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand">
            <Sparkles className="size-3" />
            开始提示
          </div>
          <p className="mt-1.5 text-[13px] leading-6 text-ink">{STORY_INTRO}</p>
        </div>
        <button
          type="button"
          onClick={() => void startStory(selectedScene)}
          className="mt-4 min-h-[48px] w-full rounded-2xl bg-brand text-[14px] font-semibold text-white active:bg-brand-strong dark:text-[#1a1830]"
        >
          开始聊天
        </button>
        {error && (
          <div className="mt-3">
            <ErrorBanner message={error} onDismiss={() => setError(null)} />
          </div>
        )}
        <DictionaryDrawer />
      </div>
    );
  }

  if (!thread || !currentScene) {
    return (
      <EmptyState
        icon={BookOpen}
        title="故事不见了"
        description="这条故事线可能已经被清理，重新选一张图片开始吧。"
        action={
          <button
            type="button"
            onClick={() => setView('select')}
            className="min-h-[46px] rounded-2xl bg-brand px-6 text-[14px] font-semibold text-white dark:text-[#1a1830]"
          >
            去选图
          </button>
        }
      />
    );
  }

  const busy = stage !== 'idle';

  return (
    <div className="pb-28">
      <div className="flex items-center gap-2 pb-3 pt-2">
        <button
          type="button"
          onClick={backToSelect}
          aria-label="返回选图"
          className="flex size-10 items-center justify-center rounded-full text-ink active:bg-surface2"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[18px] font-semibold text-ink">{thread.title}</h1>
          <p className="text-[10.5px] text-muted">故事模式 · 聊到哪里都可以</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setFullscreenUrl(currentScene.imageUrl)}
        className="block w-full overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
      >
        <img
          src={currentScene.imageUrl}
          alt="当前故事场景"
          className="aspect-[3/2] w-full object-cover"
        />
      </button>

      {messages.length === 0 && (
        <div className="mt-3 rounded-2xl border border-line bg-surface px-4 py-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand">
            <Sparkles className="size-3" />
            开始提示
          </div>
          <p className="mt-1.5 text-[13px] leading-6 text-ink">{STORY_INTRO}</p>
        </div>
      )}

      {(messages.length > 0 || stage !== 'idle') && (
        <div className="mt-4">
          <PracticeChat
            rounds={messages}
            autoPlayKey={freshCreatedAt}
            onAutoPlayed={() => setFreshCreatedAt(null)}
            pendingUserText={pendingUserText}
            stage={stage}
            voice={settings.voice}
            showNextHint={false}
          />
        </div>
      )}

      {canGenerateNextScene && (
        <button
          type="button"
          onClick={() => void openNextScene()}
          className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-brand/30 bg-brand-soft text-[13px] font-semibold text-brand active:opacity-80"
        >
          <Sparkles className="size-4" />
          生成下一幕
        </button>
      )}

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      <div
        className="fixed inset-x-0 z-30 mx-auto w-full max-w-[520px] overflow-hidden border-t border-line bg-surface px-3 py-2"
        style={{ bottom: 'calc(var(--nav-h, 4.25rem) - 2px)' }}
      >
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => setInputMode((mode) => (mode === 'voice' ? 'text' : 'voice'))}
            disabled={busy || recording}
            aria-label={inputMode === 'voice' ? '切换到文字输入' : '切换到语音输入'}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink transition active:bg-surface2 disabled:opacity-50"
          >
            <span className="relative flex size-5 items-center justify-center" aria-hidden="true">
              <Keyboard
                className={classNames(
                  'absolute size-5 transition-all duration-300',
                  inputMode === 'voice' ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-75 opacity-0',
                )}
              />
              <Mic
                className={classNames(
                  'absolute size-5 transition-all duration-300',
                  inputMode === 'text' ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-75 opacity-0',
                )}
              />
            </span>
          </button>

          <div className="relative min-w-0 flex-1">
            <div
              ref={voiceLayerRef}
              aria-hidden={inputMode !== 'voice'}
              className={classNames(
                'flex w-full items-end gap-2 transition-all duration-200 ease-out',
                inputMode === 'voice'
                  ? 'relative translate-x-0 opacity-100'
                  : 'pointer-events-none absolute inset-x-0 bottom-0 -translate-x-3 opacity-0',
              )}
            >
              <HoldToTalk
                busy={busy}
                busyLabel={stage === 'transcribing' ? '正在识别…' : 'AI 正在回复…'}
                onBeforeStart={() => {
                  setError(null);
                  return true;
                }}
                onComplete={processRecording}
                onError={setError}
                onRecordingChange={setRecording}
              />
            </div>

            <div
              ref={textLayerRef}
              aria-hidden={inputMode !== 'text'}
              className={classNames(
                'flex w-full items-end gap-2 transition-all duration-200 ease-out',
                inputMode === 'text'
                  ? 'relative translate-x-0 opacity-100'
                  : 'pointer-events-none absolute inset-x-0 bottom-0 translate-x-3 opacity-0',
              )}
            >
              <textarea
                ref={textareaRef}
                value={textDraft}
                onChange={handleDraftChange}
                disabled={busy}
                rows={1}
                aria-label="输入英文"
                placeholder="接着讲你的故事…"
                className="max-h-24 min-h-[40px] flex-1 resize-none rounded-2xl border border-line bg-surface2 px-3 py-2 text-[15px] leading-6 text-ink placeholder:text-muted focus:border-brand focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={submitText}
                disabled={busy || !textDraft.trim()}
                aria-label="发送"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white transition active:bg-brand-strong disabled:opacity-40 dark:text-[#1a1830]"
              >
                <Send className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {fullscreenUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setFullscreenUrl(null)}
        >
          <button
            type="button"
            aria-label="关闭大图"
            onClick={() => setFullscreenUrl(null)}
            className="absolute right-4 top-4 flex size-10 items-center justify-center rounded-full bg-white/10 text-white"
          >
            <X className="size-5" />
          </button>
          <img
            src={fullscreenUrl}
            alt="故事场景大图"
            className="max-h-full max-w-full object-contain"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}

      {nextSceneOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div className="w-full max-w-[460px] rounded-3xl border border-line bg-surface p-4 shadow-float">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">下一幕发生什么？</h2>
                <p className="mt-1 text-[11px] leading-5 text-muted">
                  AI 会沿用原来的角色和场景，画一张新的图。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNextSceneOpen(false)}
                disabled={nextSceneGenerating}
                aria-label="关闭"
                className="flex size-9 items-center justify-center rounded-full text-muted active:bg-surface2 disabled:opacity-50"
              >
                <X className="size-4" />
              </button>
            </div>

            <textarea
              value={nextSceneDraft}
              onChange={(event) => setNextSceneDraft(event.target.value)}
              rows={4}
              disabled={nextSceneLoading || nextSceneGenerating}
              placeholder={nextSceneLoading ? '正在从你的故事里提取下一幕…' : '例如：老人追向公交车，在湿滑的路面上滑了一下，年轻人伸手扶住他。'}
              className="mt-3 w-full resize-none rounded-2xl border border-line bg-surface2 px-3 py-2.5 text-[13.5px] leading-6 text-ink placeholder:text-muted focus:border-brand focus:outline-none disabled:opacity-60"
            />

            {nextSceneProgress && (
              <p className="mt-2 flex items-center gap-2 text-[12px] text-muted">
                <Spinner className="size-3.5" />
                {nextSceneProgress}
              </p>
            )}
            {nextSceneError && <p className="mt-2 text-[12px] text-rose-500">{nextSceneError}</p>}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNextSceneOpen(false)}
                disabled={nextSceneGenerating}
                className="min-h-[44px] rounded-2xl border border-line bg-surface text-[13px] font-medium text-ink disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void generateNextSceneImage()}
                disabled={!nextSceneDraft.trim() || nextSceneLoading || nextSceneGenerating}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-brand text-[13px] font-semibold text-white disabled:opacity-50 dark:text-[#1a1830]"
              >
                {nextSceneGenerating ? <Spinner className="size-4" /> : <ImageIcon className="size-4" />}
                生成
              </button>
            </div>
          </div>
        </div>
      )}

      <DictionaryDrawer />
    </div>
  );
}
