import { ImageResponse } from "next/og";

// The card shown when the site is shared on WhatsApp, LinkedIn, Slack or X.
export const alt = "ReturnSignal: every order, followed all the way to the money";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #08090a 0%, #17134a 100%)", color: "#edeef0", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: "linear-gradient(135deg, #9a9cff, #5e6ad2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 700 }}>↺</div>
          <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>ReturnSignal</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.02, letterSpacing: -3, maxWidth: 980 }}>Every order, followed all the way to the money.</div>
          <div style={{ fontSize: 30, color: "#a9a6e6" }}>Sales, costs, stock and returns for online shops in Pakistan.</div>
        </div>
      </div>
    ),
    size,
  );
}
