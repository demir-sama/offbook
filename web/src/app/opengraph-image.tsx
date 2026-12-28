import { ImageResponse } from "next/og";

export const alt = "OffBook: self-custodial confidential borrowing on BNB Chain";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const mark =
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48" fill="none">' +
  '<rect x="1" y="1" width="46" height="46" rx="13" fill="#11161d" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1.2"/>' +
  '<path d="M23 12.5 9.5 15.2v20.1L23 32.6V12.5Z" fill="#eef2f5" fill-opacity="0.92"/>' +
  '<path d="M13.5 20.2 19.5 19M13.5 24.4l6-1.2M13.5 28.6l6-1.2" stroke="#0a0e13" stroke-opacity="0.55" stroke-width="1.4" stroke-linecap="round"/>' +
  '<path d="M25.5 15.2 39 12.5v20.1l-13.5 2.7V15.2Z" fill="#3ee0a1" fill-opacity="0.16" stroke="#3ee0a1" stroke-opacity="0.75" stroke-width="1.3" stroke-linejoin="round"/>' +
  '<rect x="27.5" y="21.2" width="9.5" height="4.2" rx="1.2" fill="#f3ba2f" transform="rotate(-5.4 32 23)"/>' +
  '<path d="M28.4 29.2 36 27.7" stroke="#f3ba2f" stroke-opacity="0.7" stroke-width="1.4" stroke-linecap="round"/>' +
  "</svg>";

export default function OpengraphImage() {
  const markSrc = "data:image/svg+xml;base64," + Buffer.from(mark).toString("base64");
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: 64,
          background: "#05070a",
          color: "#eef2f5",
          position: "relative",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ position: "absolute", left: -160, top: -220, width: 700, height: 560, borderRadius: 9999, background: "radial-gradient(circle, rgba(243,186,47,0.38), rgba(243,186,47,0) 68%)", display: "flex" }} />
        <div style={{ position: "absolute", right: -220, bottom: -260, width: 760, height: 620, borderRadius: 9999, background: "radial-gradient(circle, rgba(62,224,161,0.30), rgba(62,224,161,0) 68%)", display: "flex" }} />

        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <img src={markSrc} width={88} height={88} alt="" />
          <div style={{ display: "flex", fontSize: 52, fontWeight: 700, letterSpacing: -2 }}>
            <span>Off</span>
            <span style={{ color: "#f3ba2f" }}>Book</span>
          </div>
          <div style={{ display: "flex", marginLeft: "auto", gap: 12 }}>
            {["Zama FHEVM", "ERC-7984", "BSC Testnet 97"].map((b) => (
              <div key={b} style={{ display: "flex", padding: "8px 16px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.06)", fontSize: 20, color: "#c9d2dc" }}>
                {b}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 44 }}>
          <div style={{ display: "flex", fontSize: 60, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.05 }}>Self-custodial confidential</div>
          <div style={{ display: "flex", fontSize: 60, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.05 }}>borrowing on BNB Chain</div>
        </div>

        <div style={{ display: "flex", gap: 20, marginTop: "auto" }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: 24, borderRadius: 22, border: "1px solid rgba(255,255,255,0.16)", background: "linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.03))" }}>
            <div style={{ display: "flex", fontSize: 20, color: "#3ee0a1" }}>Borrower view</div>
            <div style={{ display: "flex", gap: 36, marginTop: 14, fontSize: 26 }}>
              <div style={{ display: "flex", flexDirection: "column" }}><span>2.00</span><span style={{ fontSize: 18, color: "#a3aebd" }}>cWBNB</span></div>
              <div style={{ display: "flex", flexDirection: "column" }}><span>800</span><span style={{ fontSize: 18, color: "#a3aebd" }}>cUSDC</span></div>
              <div style={{ display: "flex", flexDirection: "column", color: "#3ee0a1" }}><span>66.7%</span><span style={{ fontSize: 18 }}>LTV</span></div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: 24, borderRadius: 22, border: "1px solid rgba(255,255,255,0.10)", background: "rgba(6,8,11,0.8)" }}>
            <div style={{ display: "flex", fontSize: 20, color: "#f0b429" }}>Bot view</div>
            <div style={{ display: "flex", gap: 16, marginTop: 18, alignItems: "center" }}>
              <div style={{ display: "flex", width: 120, height: 22, borderRadius: 4, background: "#23282f" }} />
              <div style={{ display: "flex", width: 150, height: 22, borderRadius: 4, background: "#23282f" }} />
              <span style={{ fontSize: 24, color: "#f0b429" }}>LTV hidden</span>
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
