import type { Metadata } from "next";
import { DemoProvider } from "@/components/demo-provider";
import { AppShell } from "@/components/app-shell";
import { BackendProvider } from "@/components/backend-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Resolve — IT support, simplified",
    template: "%s | Resolve",
  },
  description:
    "An interactive university capstone prototype for multi-agent AI IT support. Connected LangGraph support and PostgreSQL knowledge retrieval; service health remains simulated.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <DemoProvider>
          <BackendProvider>
            <AppShell>{children}</AppShell>
          </BackendProvider>
        </DemoProvider>
      </body>
    </html>
  );
}
