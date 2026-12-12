/* eslint-disable @next/next/no-html-link-for-pages */
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";

export function PreviewFrame({ children, workspace = false }: { children: ReactNode; workspace?: boolean }) {
  return <><aside className="qed-preview-notice" aria-label="미리보기 안내"><span>화면 미리보기 · 실제 서비스와 연결되지 않아요</span><a href="/?demo=1">작업대 체험</a></aside><div className="site-content">{children}</div>{!workspace && <SiteFooter />}</>;
}
