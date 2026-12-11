"use client";
// 待迁移：Avatars（Looks / Voices）、Products、Platform connections、Knowledge base、Settings（pages.js + v15-s8）。登记动作 trainAvatar
import { Shell } from "../shell/shell";
export function LooksPage() { return <Shell active="avatars" sub="looks"><div className="page" /></Shell>; }
export function VoicesPage() { return <Shell active="avatars" sub="voices"><div className="page" /></Shell>; }
export function ProductsPage() { return <Shell active="products"><div className="page" /></Shell>; }
export function ConnectionsPage() { return <Shell active="connections"><div className="page" /></Shell>; }
export function KbPage({ sub }: { sub?: string }) { return <Shell active="kb" sub={sub}><div className="page" /></Shell>; }
export function SettingsPage() { return <Shell active="settings"><div className="page" /></Shell>; }
