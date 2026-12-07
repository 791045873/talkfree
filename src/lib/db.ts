import Dexie, { type Table } from 'dexie';
import type {
  AudioCacheRecord,
  QueuedTopic,
  ReviewItem,
  ReviewSource,
  SessionRecord,
  StoryScene,
  StoryThread,
  TopicRecord,
  UsageRecord,
} from '../types';
import { toDateKey } from './utils';

const TOPIC_QUEUE_KEY = 'topic:queue';

class SpokenEnglishDB extends Dexie {
  topics!: Table<TopicRecord, string>;
  sessions!: Table<SessionRecord, number>;
  audioCache!: Table<AudioCacheRecord, string>;
  meta!: Table<{ key: string; value: unknown }, string>;
  storyThreads!: Table<StoryThread, string>;
  storyScenes!: Table<StoryScene, string>;
  reviewItems!: Table<ReviewItem, number>;

  constructor() {
    super('spoken-english');
    this.version(1).stores({
      topics: 'dateKey, createdAt',
      sessions: '++id, dateKey, topicId, createdAt',
      audioCache: 'key, createdAt',
      meta: 'key',
    });
    this.version(2).stores({
      topics: 'dateKey, createdAt',
      sessions: '++id, dateKey, topicId, createdAt, storyThreadId',
      audioCache: 'key, createdAt',
      meta: 'key',
      storyThreads: 'id, createdAt, updatedAt',
      storyScenes: 'id, threadId, createdAt',
    });
    this.version(3).stores({
      topics: 'dateKey, createdAt',
      sessions: '++id, dateKey, topicId, createdAt, storyThreadId',
      audioCache: 'key, createdAt',
      meta: 'key',
      storyThreads: 'id, createdAt, updatedAt',
      storyScenes: 'id, threadId, createdAt',
      reviewItems: '++id, createdAt, dedupeKey, reviewedAt',
    });
  }
}

export const db = new SpokenEnglishDB();

export async function getTodayTopic(dateKey = toDateKey()): Promise<TopicRecord | undefined> {
  return db.topics.get(dateKey);
}

export async function saveTodayTopic(topic: TopicRecord): Promise<void> {
  await db.topics.put(topic);
}

export async function getTopicQueue(): Promise<QueuedTopic[]> {
  const value = (await db.meta.get(TOPIC_QUEUE_KEY))?.value;
  return Array.isArray(value) ? (value as QueuedTopic[]) : [];
}

export async function saveTopicQueue(queue: QueuedTopic[]): Promise<void> {
  await db.meta.put({ key: TOPIC_QUEUE_KEY, value: queue });
}

export async function addSession(session: Omit<SessionRecord, 'id'>): Promise<number> {
  const id = await db.sessions.add(session as SessionRecord);
  return id as number;
}

export async function getSessions(): Promise<SessionRecord[]> {
  return db.sessions.orderBy('createdAt').reverse().toArray();
}

export async function getSessionsForDate(dateKey: string): Promise<SessionRecord[]> {
  return db.sessions.where('dateKey').equals(dateKey).sortBy('createdAt');
}

export async function getTtsBlob(key: string): Promise<Blob | null> {
  const record = await db.audioCache.get(key);
  return record?.blob ?? null;
}

export async function putTtsBlob(
  key: string,
  blob: Blob,
  meta: { voice: string; text: string },
): Promise<void> {
  await db.audioCache.put({
    key,
    blob,
    voice: meta.voice,
    text: meta.text,
    createdAt: Date.now(),
  });
  // 控制缓存体积：最多保留 120 条
  const count = await db.audioCache.count();
  if (count > 120) {
    const stale = await db.audioCache.orderBy('createdAt').limit(count - 120).toArray();
    await db.audioCache.bulkDelete(stale.map((item) => item.key));
  }
}

const emptyUsage = (): UsageRecord => ({
  llmTokens: 0,
  llmInputTokens: 0,
  llmCachedInputTokens: 0,
  llmOutputTokens: 0,
  asrRequests: 0,
  asrSeconds: 0,
  ttsChars: 0,
  updatedAt: Date.now(),
});

function normalizeUsage(value?: Partial<UsageRecord> | null): UsageRecord {
  const base = emptyUsage();
  if (!value) return base;
  return {
    ...base,
    ...value,
    llmInputTokens: value.llmInputTokens ?? 0,
    llmCachedInputTokens: value.llmCachedInputTokens ?? 0,
    llmOutputTokens: value.llmOutputTokens ?? 0,
    asrSeconds: value.asrSeconds ?? 0,
    updatedAt: value.updatedAt ?? Date.now(),
  };
}

export async function trackUsage(delta: Partial<Omit<UsageRecord, 'updatedAt'>>): Promise<void> {
  const keys = ['usage:total', `usage:${toDateKey()}`];
  for (const key of keys) {
    const current = (await db.meta.get(key))?.value as UsageRecord | undefined;
    const base = normalizeUsage(current);
    await db.meta.put({
      key,
      value: {
        llmTokens: base.llmTokens + (delta.llmTokens ?? 0),
        llmInputTokens: base.llmInputTokens + (delta.llmInputTokens ?? 0),
        llmCachedInputTokens:
          base.llmCachedInputTokens + (delta.llmCachedInputTokens ?? 0),
        llmOutputTokens: base.llmOutputTokens + (delta.llmOutputTokens ?? 0),
        asrRequests: base.asrRequests + (delta.asrRequests ?? 0),
        asrSeconds: base.asrSeconds + (delta.asrSeconds ?? 0),
        ttsChars: base.ttsChars + (delta.ttsChars ?? 0),
        updatedAt: Date.now(),
      } satisfies UsageRecord,
    });
  }
}

export async function getUsage(dateKey = toDateKey()): Promise<UsageRecord> {
  const value = (await db.meta.get(`usage:${dateKey}`))?.value as UsageRecord | undefined;
  return normalizeUsage(value);
}

export async function getTotalUsage(): Promise<UsageRecord> {
  const value = (await db.meta.get('usage:total'))?.value as UsageRecord | undefined;
  return normalizeUsage(value);
}

export async function createStoryThread(input: {
  id: string;
  rootSceneId: string;
  title: string;
  createdAt: number;
}): Promise<StoryThread> {
  const thread: StoryThread = {
    ...input,
    updatedAt: input.createdAt,
  };
  await db.storyThreads.put(thread);
  return thread;
}

export async function getStoryThread(id: string): Promise<StoryThread | undefined> {
  return db.storyThreads.get(id);
}

export async function listStoryThreads(): Promise<StoryThread[]> {
  return db.storyThreads.orderBy('updatedAt').reverse().toArray();
}

export async function touchStoryThread(id: string, updatedAt = Date.now()): Promise<void> {
  const thread = await db.storyThreads.get(id);
  if (!thread) return;
  await db.storyThreads.put({ ...thread, updatedAt });
}

export async function addStoryScene(scene: StoryScene): Promise<void> {
  await db.storyScenes.put(scene);
}

export async function getStoryScenes(threadId: string): Promise<StoryScene[]> {
  return db.storyScenes.where('threadId').equals(threadId).sortBy('createdAt');
}

export async function getStoryMessages(threadId: string): Promise<SessionRecord[]> {
  return db.sessions.where('storyThreadId').equals(threadId).sortBy('createdAt');
}

export async function getLatestStoryScene(threadId: string): Promise<StoryScene | undefined> {
  const scenes = await getStoryScenes(threadId);
  return scenes[scenes.length - 1];
}

function reviewDedupeKey(source: ReviewSource, text: string): string {
  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  return `${source}|${normalize(text)}`;
}

export async function addReviewItem(input: {
  text: string;
  source: ReviewSource;
  reasonZh?: string;
  correctionType?: ReviewItem['correctionType'];
}): Promise<{ item: ReviewItem; duplicate: boolean }> {
  const text = input.text.trim();
  const dedupeKey = reviewDedupeKey(input.source, text);
  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  const existing = (await db.reviewItems.toArray()).find(
    (item) =>
      item.source === input.source && normalize(item.text) === normalize(text),
  );
  if (existing) {
    return { item: existing, duplicate: true };
  }
  const item: ReviewItem = {
    text,
    source: input.source,
    reasonZh: input.reasonZh?.trim() || undefined,
    correctionType: input.correctionType,
    dedupeKey,
    createdAt: Date.now(),
    reviewCount: 0,
  };
  const id = await db.reviewItems.add(item);
  return { item: { ...item, id }, duplicate: false };
}

export async function listReviewItems(): Promise<ReviewItem[]> {
  return db.reviewItems.orderBy('createdAt').reverse().toArray();
}

export async function toggleReviewItemReviewed(id: number): Promise<void> {
  const item = await db.reviewItems.get(id);
  if (!item) return;
  if (item.reviewedAt) {
    await db.reviewItems.put({ ...item, reviewedAt: undefined });
  } else {
    await db.reviewItems.put({
      ...item,
      reviewedAt: Date.now(),
      reviewCount: item.reviewCount + 1,
    });
  }
}

export async function deleteReviewItem(id: number): Promise<void> {
  await db.reviewItems.delete(id);
}

export async function deleteReviewItems(ids: number[]): Promise<void> {
  await db.reviewItems.bulkDelete(ids);
}

export async function clearReviewItems(): Promise<void> {
  await db.reviewItems.clear();
}

export async function clearAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.topics,
      db.sessions,
      db.audioCache,
      db.meta,
      db.storyThreads,
      db.storyScenes,
      db.reviewItems,
    ],
    async () => {
      await Promise.all([
        db.topics.clear(),
        db.sessions.clear(),
        db.audioCache.clear(),
        db.meta.clear(),
        db.storyThreads.clear(),
        db.storyScenes.clear(),
        db.reviewItems.clear(),
      ]);
    },
  );
}
