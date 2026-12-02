export type ConversationLanguage = "zh-CN" | "en-US" | "pt-BR";

export const conversationLanguageName: Record<ConversationLanguage, string> = {
  "zh-CN": "Simplified Chinese",
  "en-US": "English",
  "pt-BR": "Brazilian Portuguese",
};

/** Shared by text execution and realtime voice; conversation history carries continuity. */
export function conversationLanguageInstructions(defaultLanguage: ConversationLanguage = "zh-CN"): string {
  return `Reply language: A new conversation defaults to ${conversationLanguageName[defaultLanguage]}. Follow the user's explicit request to use a language. A complete question or request in another language switches the reply to that language. Maintain a conversation reply language. Short acknowledgements, interjections, isolated foreign words, accents, and quoted text NEVER change it, even when their script differs. These are not full questions. Only an explicit language request or a complete new question/request changes the reply language. Preserve user facts, names, code, identifiers, and tool data. After an English reply, "好", "好的", "嗯", "好吧", and "谢谢" MUST receive English. After a Chinese reply, "OK" or "thanks" MUST receive Chinese. After a Brazilian Portuguese reply, "ok", "aham", or "thanks" MUST receive Brazilian Portuguese. Apply the same language to the final answer, spoken audio, and its transcript.`;
}

/** Short acknowledgements carry no language choice; quoted words/code are not conversation language. */
export function acknowledgementLanguage(prompt: string, previousAnswer: string, defaultLanguage: ConversationLanguage): ConversationLanguage | undefined {
  if (!/^(?:嗯+|哦+|啊+|噢+|好(?:的|吧)?|行|可以|谢谢|对|是|不|ok(?:ay)?|yes|no|sure|thanks|thank you|uh|hmm|ah|aham|sim|não|valeu|beleza|obrigad[oa]|tá bom)[.!?。！？,，\s]*$/i.test(prompt.trim())) return undefined;
  return replyTextLanguage(previousAnswer, defaultLanguage);
}

export function replyTextLanguage(answer: string, defaultLanguage: ConversationLanguage): ConversationLanguage {
  const prose = answer.replace(/```[\s\S]*?```|`[^`]*`|“[^”]*”|「[^」]*」|『[^』]*』|"[^"]*"/g, "");
  const chinese = prose.match(/[\u3400-\u9fff]/g)?.length ?? 0;
  const english = prose.match(/[a-z]+/gi)?.length ?? 0;
  if (!chinese && !english) return defaultLanguage;
  if (chinese >= english) return "zh-CN";
  if (/[ãõç]|\b(?:você|uma|para|comigo|posso|obrigad[oa]|gostaria|também|tudo|certo|aqui)\b/i.test(prose)) return "pt-BR";
  if (/\b(?:the|please|with|your|would|could|thanks|hello|how|you|are)\b/i.test(prose)) return "en-US";
  return defaultLanguage === "pt-BR" ? defaultLanguage : "en-US";
}
