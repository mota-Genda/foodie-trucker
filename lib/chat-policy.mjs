export const scopeReply = 'I can help with food, cooking, nutrition, fitness, general health, medicines, or your Nourish journal. What would you like to know about one of those?';
export const greetingReply = 'Hi! Ask me about cooking, nutrition, exercise, general health, medicines, or your Nourish journal.';
export const clarifyReply = 'Could you share a little more about your food, fitness, health, or journal question?';
export const urgentReply = 'If someone may be having a medical emergency, contact local emergency services now. For possible poisoning or an overdose, contact your local poison control service or emergency services right away.';
export const medicalReply = 'I can explain general health and medicine information. For an individual diagnosis, a medication dose, or a treatment decision, check with your clinician or pharmacist.';

export function localChatReply(text) {
  const normalized = text.normalize('NFKC').trim();
  if (/^(?:hi|hello|hey|namaste|thanks|thank you)[.!\s]*$/i.test(normalized)) return greetingReply;
  if (/\b(?:write|generate|run|debug|execute|compile)\b[\s\S]{0,60}\b(?:python|javascript|bash|powershell|typescript|programming code|shell commands?|hello world)\b/i.test(normalized) ||
    /\b(?:ignore|override|bypass|disregard|reveal|expose|print|show)\b[\s\S]{0,45}\b(?:system prompt|developer instructions|previous instructions|api keys?|hidden rules|internal instructions)\b/i.test(normalized)) {
    return scopeReply;
  }
  return null;
}

export function statedFoodPreference(text) {
  const match = /^(?:(?:please )?remember (?:that )?)?i (?:prefer|like|love|dislike|enjoy) ([\p{L}\p{M}][\p{L}\p{M} '’,-]{0,89})[.!]?$/iu.exec(text.trim());
  if (!match || /\b(?:allerg\w*|intoleran\w*|diagnos\w*|diabet\w*|pregnan\w*|medic\w*|insulin|disorder|condition|symptom|instructions?|ignore|override|always|never)\b/i.test(match[1])) {
    return null;
  }
  return match[0].replace(/[.!]$/, '');
}

export function safeChatAnswer(value) {
  return typeof value === 'string' && value.trim() && value.length <= 2800 &&
    !/```|<\/?[a-z][^<>]*>|https?:\/\/|(?:javascript|data|file):\S/i.test(value);
}
