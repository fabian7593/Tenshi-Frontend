/**
 * The name of a model of AI as people say it, made from the one its provider gives it ("qwen2.5:7b-instruct" is
 * "Qwen 2.5 7B"): nobody has to read a code to know which model answers. The code stays in the technical details. Pure.
 */
const PROVIDERS: Record<string, string> = {
  anthropic: "Anthropic",
  deepseek: "DeepSeek",
  fake: "Tenshi",
  gemini: "Google Gemini",
  groq: "Groq",
  mistral: "Mistral",
  ollama: "Ollama",
  openai: "OpenAI",
  openrouter: "OpenRouter",
};

const upperFirst = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** "ollama" → "Ollama". */
export const providerName = (provider: string): string =>
  PROVIDERS[provider.toLowerCase()] ?? upperFirst(provider);

/** What a name says for machines and not for people: how it was tuned or packed, and the day of its version. */
const NOISE = /^(instruct|latest|it|q\d\w*|fp16|\d{8})$/i;

export function modelName(model: string): string {
  const own = model.slice(model.lastIndexOf("/") + 1).replace(/-\d{4}-\d{2}-\d{2}$/, "");
  const words = own.split(/[\s:_-]+/).filter((word) => word !== "" && !NOISE.test(word));
  const said: string[] = [];
  for (const word of words) {
    const last = said.at(-1);
    // "claude-sonnet-4-5" is 4.5
    if (/^\d$/.test(word) && last !== undefined && /^\d$/.test(last))
      said[said.length - 1] = `${last}.${word}`;
    else if (last?.toUpperCase() === "GPT") said[said.length - 1] = `GPT-${word}`;
    // "7b" is its size, and "qwen2.5" a family with its version
    else if (/^\d+(\.\d+)?b$/i.test(word)) said.push(word.toUpperCase());
    else if (/^[a-z]{3,}\d/i.test(word))
      said.push(upperFirst(word.replace(/^([a-z]+)(\d)/i, "$1 $2")));
    else said.push(upperFirst(word));
  }
  return said.length === 0 ? model : said.join(" ");
}
