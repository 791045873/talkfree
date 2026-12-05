const ACTIVE_STORY_THREAD_KEY = 'spoken-english:story-active-thread';

export function setActiveStoryThread(threadId: string | null): void {
  try {
    if (threadId) localStorage.setItem(ACTIVE_STORY_THREAD_KEY, threadId);
    else localStorage.removeItem(ACTIVE_STORY_THREAD_KEY);
  } catch {
    // localStorage 不可用时不影响当前页面
  }
}

export function getActiveStoryThread(): string | null {
  try {
    return localStorage.getItem(ACTIVE_STORY_THREAD_KEY);
  } catch {
    return null;
  }
}
