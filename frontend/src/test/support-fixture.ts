import type { SupportReply } from "@/lib/api/support";
export const guidance: SupportReply = {
  category: "VPN",
  priority: "Medium",
  intent: "knowledge",
  trace: ["Intake", "Knowledge"],
  sources: [
    {
      chunkId: "chunk-1",
      documentId: "kb-vpn-disconnect",
      title: "VPN guidance",
      text: "Use the approved VPN gateway.",
      sourceReference: "synthetic://knowledge/kb-vpn-disconnect",
      category: "VPN",
      distance: 0.2,
      distanceMetric: "cosine",
    },
  ],
  answer: "Use the approved VPN gateway.",
  outcome: "guidance",
  reason: null,
  handoff: null,
  mode: "extractive",
};
