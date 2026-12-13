"use client";

/* 试听：同一时间只放一条；再点同一条就停。与原型 core.js playVoice / stopAudio 一致：
   关弹层、每次 render、换页都会停。 */
import { useSyncExternalStore } from "react";
import { VOICES } from "../../lib/data";
import { onClose } from "../../lib/overlay";
import { onBeforeRender } from "../../lib/store";

let audio: HTMLAudioElement | null = null;
let playing: string | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

const stopHooks: Array<() => void> = [];
/** 停止时附带的动作：原型 stopAudio 会把所有 .play.on 按钮复位（检查页的手机预览） */
export const onStopAudio = (fn: () => void) => { stopHooks.push(fn); };
export function stopAudio() {
  if (audio) { audio.pause(); audio = null; }
  if (typeof window !== "undefined" && window.speechSynthesis) speechSynthesis.cancel();
  if (playing) { playing = null; emit(); }
  stopHooks.forEach((f) => f());
}
/** o：按调过的语速、音量试听（主播和声音里的调音） */
export function playVoice(id: string, o?: { rate?: number; vol?: number }) {
  const was = playing === id;
  stopAudio();
  if (was) return;
  const v = VOICES.find((x) => x.id === id);
  if (!v) return;
  audio = new Audio(v.file);
  if (o) { audio.playbackRate = o.rate || 1; audio.volume = Math.min(1, (o.vol || 100) / 120); }
  audio.play().catch(() => {});
  audio.onended = () => stopAudio();
  playing = id;
  emit();
}
export const usePlaying = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => playing, () => null);

onBeforeRender(stopAudio);
onClose(() => stopAudio());
