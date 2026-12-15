/* 各市场的声音，接在英语声音后面（编辑页和声音库共用，按 id 去重，谁先加载都一样） */
import { VOICES } from "../../lib/data";

type V = (typeof VOICES)[number] & { lang?: string };
(VOICES as V[]).forEach((v) => { if (!v.lang) v.lang = "English"; });
/** 语言 → [口音, [id, 名字, 性别, 语气]…]；试听各读自己的语言，文件名就是 id */
const MARKET: Record<string, [string, ...[string, string, "F" | "M", string][]]> = {
  "Bahasa Melayu": ["Malay", ["ms_f", "Ramah Mesra", "F", "Warm"], ["ms_m", "Abang Santai", "M", "Relaxed"], ["ms_f2", "Kak Ceria", "F", "Cheerful"]],
  "Bahasa Indonesia": ["Indonesian", ["id_m", "Suara Cerah", "M", "Bright"], ["id_f", "Kak Ramah", "F", "Friendly"], ["id_f2", "Suara Lembut", "F", "Soft"]],
  "ไทย": ["Thai", ["th_f", "Thai Bright", "F", "Bright"], ["th_m", "Thai Steady", "M", "Steady"], ["th_f2", "Thai Gentle", "F", "Gentle"]],
  "Tiếng Việt": ["Vietnamese", ["vi_f", "Vietnamese Soft", "F", "Soft"], ["vi_m", "Vietnamese Crisp", "M", "Crisp"], ["vi_f2", "Vietnamese Lively", "F", "Lively"]],
  Filipino: ["Filipino", ["fil_f", "Ate Masaya", "F", "Cheerful"], ["fil_m", "Kuya Kwento", "M", "Friendly"]],
  "繁體中文": ["Mandarin (Taiwan)", ["tw_f", "Taiwan Warm", "F", "Warm"], ["tw_m", "Taiwan Steady", "M", "Steady"]],
  "日本語": ["Japanese", ["ja_f", "Japanese Polite", "F", "Gentle"], ["ja_m", "Japanese Calm", "M", "Calm"]],
  "Português": ["Brazilian Portuguese", ["pt_f", "Voz Animada", "F", "Lively"], ["pt_m", "Papo Reto", "M", "Crisp"]],
  "Español": ["Mexican Spanish", ["es_m", "Locutor Claro", "M", "Crisp"], ["es_f", "Amiga Alegre", "F", "Cheerful"], ["es_f2", "Voz Serena", "F", "Calm"]],
};
Object.entries(MARKET).forEach(([lang, [accent, ...l]]) => l.forEach(([id, name, gender, tone]) => {
  if (!VOICES.find((x) => x.id === id)) VOICES.push({ id, name, gender, accent, tone, lang, file: `assets/vo-${id}.mp3`, synth: gender === "M" ? "Daniel" : "Samantha" } as V);
}));
export {};
