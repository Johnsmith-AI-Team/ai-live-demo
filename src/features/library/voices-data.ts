/* 原型 Step 3 给声音补的语言和各市场声音（与 builder 模块同一份数据，按 id 去重，谁先加载都一样） */
import { VOICES } from "../../lib/data";

type V = (typeof VOICES)[number] & { lang?: string };
(VOICES as V[]).forEach((v) => { if (!v.lang) v.lang = "English"; });
[
  { id: "ms_f", name: "Ramah Mesra", gender: "F", accent: "Malay", tone: "Warm", lang: "Bahasa Melayu" },
  { id: "id_m", name: "Suara Cerah", gender: "M", accent: "Indonesian", tone: "Bright", lang: "Bahasa Indonesia" },
  { id: "id_f", name: "Kak Ramah", gender: "F", accent: "Indonesian", tone: "Friendly", lang: "Bahasa Indonesia" },
  { id: "th_f", name: "Thai Bright", gender: "F", accent: "Thai", tone: "Bright", lang: "ไทย" },
  { id: "vi_f", name: "Vietnamese Soft", gender: "F", accent: "Vietnamese", tone: "Soft", lang: "Tiếng Việt" },
  { id: "es_m", name: "Locutor Claro", gender: "M", accent: "Mexican Spanish", tone: "Clear", lang: "Español" },
  { id: "pt_f", name: "Voz Animada", gender: "F", accent: "Brazilian Portuguese", tone: "Lively", lang: "Português" },
].forEach((v) => {
  if (!VOICES.find((x) => x.id === v.id)) VOICES.push(Object.assign({ file: v.gender === "M" ? "/assets/voice-1.mp3" : "/assets/voice-0.mp3", synth: v.gender === "M" ? "Daniel" : "Samantha" }, v) as V);
});
export {};
