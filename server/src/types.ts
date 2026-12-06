export type CorrectionType = 'grammar' | 'word_choice' | 'collocation' | 'other';

export interface Correction {
  original: string;
  corrected: string;
  reason_zh: string;
  type: CorrectionType;
}

export interface StoryCorrectionResult {
  corrections: Correction[];
  optimized_full_sentence: string;
  reply_text: string;
  reply_translation_zh?: string;
}

export interface PracticeCorrectionResult extends StoryCorrectionResult {
  next_hint_zh?: string;
}

export interface TopicDraft {
  scene_en: string;
  title_en: string;
  title_zh: string;
  prompt_zh: string;
  icebreaker_en: string;
  icebreaker_zh?: string;
  icebreaker_role?: 'learner' | 'assistant';
  tags?: string[];
  hints_zh?: string[];
}

export interface NextSceneExtraction {
  has_next_event: boolean;
  next_event_zh?: string;
  next_event_en?: string;
  characters?: string[];
  setting?: string;
  mood?: string;
}

export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
}

export interface ProviderMeta {
  provider: string;
  model: string;
  latencyMs: number;
  usage?: ChatUsage;
}

export interface GeneratedImage {
  url: string;
  key: string;
  width: number;
  height: number;
  mimeType: string;
  size: number;
}

export type JobStatus = 'pending' | 'running' | 'done' | 'failed';

export interface ImageJob {
  id: string;
  status: JobStatus;
  createdAt: number;
  updatedAt: number;
  progress?: number;
  cobabaTaskId?: string;
  prompt?: string;
  image?: GeneratedImage;
  error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
  meta?: {
    provider: string;
    model: string;
    latencyMs: number;
  };
}
