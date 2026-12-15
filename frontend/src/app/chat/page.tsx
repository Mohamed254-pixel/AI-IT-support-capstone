"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import DemoChat from "@/components/demo-chat";
import { SupportChat } from "@/components/support-chat";
function ChatMode() {
  const params = useSearchParams();
  return params.get("mode") === "demo" ? (
    <>
      <p className="callout">
        Browser-only simulator · <Link href="/chat">Use connected support</Link>
      </p>
      <DemoChat />
    </>
  ) : (
    <SupportChat />
  );
}
export default function ChatPage() {
  return (
    <Suspense fallback={<p role="status">Loading support workspace…</p>}>
      <ChatMode />
    </Suspense>
  );
}
