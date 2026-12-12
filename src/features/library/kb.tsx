"use client";

/* 知识库（1.0 导航：品牌资料 / 商品知识 / 通用问答 / 通用知识） */
import { BrandPage } from "./kb-brand";
import { FaqPage } from "./kb-faq";
import { GkPage } from "./kb-gk";
import { PkPage } from "./kb-pk";

export function KbPage({ sub }: { sub?: string }) {
  if (sub === "pk") return <PkPage />;
  if (sub === "faq") return <FaqPage />;
  if (sub === "gk") return <GkPage />;
  return <BrandPage />;
}
