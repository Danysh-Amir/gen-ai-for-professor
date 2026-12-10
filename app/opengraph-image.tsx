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
          <svg width="64" height="64" viewBox="0 0 32 32">
            <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9a9cff" /><stop offset="1" stopColor="#5e6ad2" /></linearGradient></defs>
            <rect width="32" height="32" rx="9" fill="url(#g)" />
            <path d="M23.3 12.2A8 8 0 1 0 24 18.4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M24.4 7.9v4.8h-4.8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12.6 14.6 16 12.8l3.4 1.8v3.8L16 20.2l-3.4-1.8z" fill="#fff" />
          </svg>
          <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>ReturnSignal</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.02, letterSpacing: -3, maxWidth: 980 }}>Every order, followed all the way to the money.</div>
          <div style={{ fontSize: 30, color: "#a9a6e6" }}>Sales, costs, stock and returns for online shops in the UK, the US and beyond.</div>
        </div>
      </div>
    ),
    size,
  );
}
