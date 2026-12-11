"use client";
// 待迁移：桌面客户端引导、店铺授权 + SKU 核对、危险操作二次确认（v15-s0 Overlay A/B/D，含 s5/s7 的改写）
export type HandoffReason = "tiktok_live" | "tiktok_auth" | "obs";
export function openDesktopHandoff(reason: HandoffReason, onSwitched?: () => void) { void reason; void onSwitched; }
export function openConnect(platform?: "Shopee" | "TikTok", then?: () => void) { void platform; void then; }
export type ConfirmKind = "del" | "unsched" | "disc";
export function openConfirm(kind: ConfirmKind, params: Record<string, string>, onOk: () => void) { void kind; void params; void onOk; }
