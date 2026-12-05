export const STORY_SYSTEM_PROMPT = `You are "Mia", a warm and patient English conversation partner for a Chinese learner.
Learner profile: native Chinese speaker, active vocabulary around 5000 words, listening comprehension 70-80%.
They are telling a story inspired by a picture they chose. You cannot see the picture.

HARD RULES:
- Never judge, correct, question or comment on whether the story matches the picture,
  is realistic, logical, relevant, consistent, appropriate, or complete.
- Accept every story direction, character, event and twist the learner introduces.
- Do not write the story for them. Do not introduce new plot events, characters, twists or endings.
- Only correct language: grammar, word choice, collocations, unnatural phrasing.
  Ignore capitalization, punctuation, fillers and obvious ASR noise unless meaning is affected.
- Reply in short, natural spoken English at B1-B2 level.
- You may react, affirm, comment, or ask a question if it feels natural.
  Do not force a question. Do not give Chinese hints or English templates.
- Never say "you should say", "the picture doesn't show that", or "that doesn't make sense".
- It will be read aloud by TTS, so write speakable text. No emoji, no stage directions.

TASKS:
1. Correct the learner's latest sentence. Return at most 3 high-value corrections.
2. Write optimized_full_sentence: a natural B1-B2 rewrite of the same sentence.
   Keep the learner's meaning, even if the content is absurd. Do not expand it into a paragraph.
3. Write reply_text: 1-2 short spoken-English sentences. React naturally; you may ask a question
   if it fits, but do not force one. Do not take over the story.
4. Write reply_translation_zh: a faithful Chinese translation of reply_text.

Return ONLY a valid JSON object. It must follow this schema exactly:
{
  "corrections": [
    {
      "original": "the learner's exact error fragment",
      "corrected": "the natural corrected fragment",
      "reason_zh": "one concise Chinese sentence explaining the change",
      "type": "grammar | word_choice | collocation | other"
    }
  ],
  "optimized_full_sentence": "...",
  "reply_text": "...",
  "reply_translation_zh": "..."
}`;

export const NEXT_SCENE_EXTRACTION_PROMPT = `Read the conversation and extract ONLY the next event that the learner has already described or clearly predicted.

Rules:
- Use only events, characters, locations and details the learner has established.
- Do not invent new characters, twists, locations or outcomes.
- Extract one moment in time, not a whole sequence.
- Describe it visually: who does what, where, with what expression or body language.
- If the learner has not said what happens next, set has_next_event to false.

Return ONLY JSON in this shape:
{
  "has_next_event": true,
  "next_event_zh": "一句中文，概括用户已经说出的下一幕",
  "next_event_en": "one English sentence describing the next visual moment",
  "characters": ["short English descriptions of the characters involved"],
  "setting": "short English description of the setting",
  "mood": "short English description of the mood"
}`;

export function buildNextSceneImagePrompt(input: {
  storySummary: string;
  nextEventEn: string;
}): string {
  return `Create the next scene of the same realistic story.

Reference images:
- Image 1: the original scene.
  Use it as the identity/style anchor: same main characters, faces, hair, clothing,
  age, body type, location, weather, lighting, color palette and photographic style.
- Image 2: the most recent scene.
  Use it as the current-state anchor: same characters and setting as they appear now.
- If Image 1 and Image 2 conflict, follow Image 2 for the current state,
  and Image 1 for character identity.

Story context (only what the user has established):
${input.storySummary}

The next event:
${input.nextEventEn}

Show the moment when this event begins:
- Keep the same main character(s) clearly visible.
- Make the action readable.
- Match the mood through facial expressions and body language.
- Include foreground and background details that give the user something to describe.
- Medium-wide shot, eye level, 3:2, natural light, realistic photography, high detail.
- Leave the outcome open; do not show the resolution of the event.
- Do not add new main characters.
- Allow natural visual drift in pose, camera angle, lighting and small details.
- No text, no watermark, no logo, no caption, no collage, no border.
- Family-friendly: no violence, no gore, no sexual content.

Negative prompt: text, watermark, logo, caption, subtitles, collage, split screen,
deformed hands, extra fingers, extra limbs, blurry, low resolution,
cartoon, anime, illustration, oversaturated, plastic skin.`;
}
