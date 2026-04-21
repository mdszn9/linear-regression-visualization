import { useState, useRef, useCallback, useEffect } from "react";

const W = 480, H = 460;
const PAD_L = 46, PAD_R = 18, PAD_T = 18, PAD_B = 38;
const X_MIN = 0, X_MAX = 10;
const Y_MIN = 0, Y_MAX = 10;
const LR = 0.005;
const EPOCH_DELAY = 40;

const font = "'JetBrains Mono', 'Fira Code', 'SF Mono', monospace";

function rand(a, b) { return Math.random() * (b - a) + a; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function toCanvas(px, py) {
  const x = PAD_L + (px - X_MIN) / (X_MAX - X_MIN) * (W - PAD_L - PAD_R);
  const y = H - PAD_B - (py - Y_MIN) / (Y_MAX - Y_MIN) * (H - PAD_T - PAD_B);
  return [x, y];
}
function fromCanvas(cx, cy) {
  const px = (cx - PAD_L) / (W - PAD_L - PAD_R) * (X_MAX - X_MIN) + X_MIN;
  const py = (H - PAD_B - cy) / (H - PAD_T - PAD_B) * (Y_MAX - Y_MIN) + Y_MIN;
  return [px, py];
}

const PRESETS = {
  clean: {
    label: "Clean Linear",
    data: () => {
      const trueW = 0.8, trueB = 1.2;
      return [...Array(14)].map(() => {
        const x = rand(0.5, 9.5);
        const y = trueW * x + trueB + rand(-0.3, 0.3);
        return { x, y: clamp(y, 0, 10) };
      });
    },
  },
  noisy: {
    label: "Noisy",
    data: () => {
      const trueW = 0.6, trueB = 2;
      return [...Array(16)].map(() => {
        const x = rand(0.5, 9.5);
        const y = trueW * x + trueB + rand(-1.4, 1.4);
        return { x, y: clamp(y, 0, 10) };
      });
    },
  },
  steep: {
    label: "Steep",
    data: () => {
      const trueW = 1.3, trueB = -2;
      return [...Array(14)].map(() => {
        const x = rand(1.5, 9);
        const y = trueW * x + trueB + rand(-0.4, 0.4);
        return { x, y: clamp(y, 0, 10) };
      });
    },
  },
  outliers: {
    label: "With Outliers",
    data: () => {
      const trueW = 0.5, trueB = 2.5;
      const base = [...Array(12)].map(() => {
        const x = rand(1, 9);
        return { x, y: clamp(trueW * x + trueB + rand(-0.3, 0.3), 0, 10) };
      });
      return [...base, { x: 2, y: 9 }, { x: 8.5, y: 1.5 }];
    },
  },
};

function LossContour({ points, w, b, history }) {
  const CW = 260, CH = 260;
  const PADC = 28;
  const wMin = -2, wMax = 3;
  const bMin = -3, bMax = 7;
  const GRID = 32;
  const toX = (v) => PADC + (v - wMin) / (wMax - wMin) * (CW - 2 * PADC);
  const toY = (v) => CH - PADC - (v - bMin) / (bMax - bMin) * (CH - PADC - 16);

  const cells = [];
  let maxLoss = 0;
  const grid = [];
  if (points.length > 0) {
    for (let i = 0; i < GRID; i++) {
      const row = [];
      for (let j = 0; j < GRID; j++) {
        const wa = wMin + (i + 0.5) / GRID * (wMax - wMin);
        const bb = bMin + (j + 0.5) / GRID * (bMax - bMin);
        let loss = 0;
        for (const p of points) {
          const d = wa * p.x + bb - p.y;
          loss += d * d;
        }
        loss /= points.length;
        row.push(loss);
        if (loss > maxLoss) maxLoss = loss;
      }
      grid.push(row);
    }
    const capped = Math.min(maxLoss, 40);
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        const wa = wMin + (i + 0.5) / GRID * (wMax - wMin);
        const bb = bMin + (j + 0.5) / GRID * (bMax - bMin);
        const t = Math.min(1, grid[i][j] / capped);
        const r = Math.round(40 + t * 210);
        const g = Math.round(70 + t * 40);
        const bl = Math.round(180 - t * 120);
        const [cx, cy] = [toX(wa), toY(bb)];
        const cw = (CW - 2 * PADC) / GRID + 0.8;
        const ch = (CH - PADC - 16) / GRID + 0.8;
        cells.push(
          <rect key={`${i}-${j}`} x={cx - cw / 2} y={cy - ch / 2} width={cw} height={ch} fill={`rgba(${r},${g},${bl},0.55)`} />
        );
      }
    }
  }

  const trajectory = history.length > 1
    ? history.map((h, i) => `${i === 0 ? "M" : "L"}${toX(clamp(h.w, wMin, wMax)).toFixed(1)},${toY(clamp(h.b, bMin, bMax)).toFixed(1)}`).join(" ")
    : "";

  return (
    <svg viewBox={`0 0 ${CW} ${CH}`} style={{ width: "100%", display: "block", background: "#0b1225", borderRadius: 6 }}>
      {cells}
      <line x1={PADC} y1={toY(0)} x2={CW - PADC} y2={toY(0)} stroke="#334155" strokeWidth="0.5" />
      <line x1={toX(0)} y1={PADC} x2={toX(0)} y2={CH - 16} stroke="#334155" strokeWidth="0.5" />
      {trajectory && <path d={trajectory} fill="none" stroke="#34d399" strokeWidth="1.2" opacity="0.9" />}
      <circle cx={toX(clamp(w, wMin, wMax))} cy={toY(clamp(b, bMin, bMax))} r={4.5} fill="#34d399" stroke="#0b1225" strokeWidth="1.5" />
      <text x={CW - 6} y={toY(0) - 3} textAnchor="end" fill="#64748b" fontSize="8" fontFamily={font}>w</text>
      <text x={toX(0) + 4} y={12} fill="#64748b" fontSize="8" fontFamily={font}>b</text>
      <text x={CW / 2} y={CH - 4} textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily={font}>MSE over (w, b)</text>
    </svg>
  );
}

function btn(active, color) {
  return {
    background: active ? color : "#1e293b",
    color: active ? "#0b1225" : "#e2e8f0",
    border: `1px solid ${active ? color : "#334155"}`,
    borderRadius: 4,
    padding: "5px 12px",
    fontSize: 11,
    fontFamily: font,
    cursor: "pointer",
    fontWeight: active ? 600 : 400,
  };
}

export default function App() {
  const [points, setPoints] = useState([]);
  const [w, setW] = useState(() => rand(-0.5, 0.5));
  const [b, setB] = useState(() => rand(0, 3));
  const [training, setTraining] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [mse, setMse] = useState(null);
  const [r2, setR2] = useState(null);
  const [showResid, setShowResid] = useState(true);
  const [wHistory, setWHistory] = useState([]);
  const [lossHistory, setLossHistory] = useState([]);
  const trainRef = useRef(false);
  const wbRef = useRef({ w, b });
  useEffect(() => { wbRef.current = { w, b }; }, [w, b]);

  const handleCanvasClick = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    const [px, py] = fromCanvas(cx, cy);
    if (px < X_MIN || px > X_MAX || py < Y_MIN || py > Y_MAX) return;
    setPoints((p) => [...p, { x: px, y: py }]);
  }, []);

  const resetWeights = () => {
    setW(rand(-0.5, 0.5));
    setB(rand(0, 3));
    setEpoch(0); setMse(null); setR2(null);
    setWHistory([]); setLossHistory([]);
  };

  const reset = () => {
    trainRef.current = false;
    setTraining(false);
    setPoints([]);
    resetWeights();
  };

  const loadPreset = (key) => {
    trainRef.current = false;
    setTraining(false);
    setPoints(PRESETS[key].data());
    resetWeights();
  };

  const trainStep = useCallback(() => {
    if (!trainRef.current) return;
    setPoints((pts) => {
      if (pts.length < 2) { trainRef.current = false; setTraining(false); return pts; }
      let { w: cw, b: cb } = wbRef.current;
      let sse = 0;
      let dw = 0, db = 0;
      const meanY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      let sst = 0;
      for (const p of pts) {
        const pred = cw * p.x + cb;
        const err = pred - p.y;
        dw += err * p.x;
        db += err;
        sse += err * err;
        sst += (p.y - meanY) * (p.y - meanY);
      }
      const n = pts.length;
      cw -= LR * (2 * dw / n);
      cb -= LR * (2 * db / n);
      setW(cw); setB(cb);
      const m = sse / n;
      const rSquared = sst > 1e-9 ? 1 - sse / sst : 0;
      setMse(m);
      setR2(rSquared);
      setEpoch((e) => e + 1);
      setWHistory((h) => {
        const next = [...h, { w: cw, b: cb }];
        return next.length > 300 ? next.slice(-300) : next;
      });
      setLossHistory((h) => {
        const next = [...h, m];
        return next.length > 140 ? next.slice(-140) : next;
      });
      return pts;
    });
    setTimeout(trainStep, EPOCH_DELAY);
  }, []);

  const toggleTrain = () => {
    if (training) { trainRef.current = false; setTraining(false); }
    else { trainRef.current = true; setTraining(true); setTimeout(trainStep, EPOCH_DELAY); }
  };

  const [lx1, ly1] = toCanvas(X_MIN, w * X_MIN + b);
  const [lx2, ly2] = toCanvas(X_MAX, w * X_MAX + b);

  const ticksX = [0, 2, 4, 6, 8, 10];
  const ticksY = [0, 2, 4, 6, 8, 10];

  const lossChart = lossHistory.length > 1 ? (() => {
    const maxL = Math.max(...lossHistory, 0.01);
    const cw = 260, ch = 50;
    const step = cw / (lossHistory.length - 1);
    const d = lossHistory.map((v, i) => {
      const x = i * step;
      const y = ch - (v / maxL) * (ch - 4) - 2;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    return (
      <svg viewBox={`0 0 ${cw} ${ch}`} style={{ width: "100%", height: 50, display: "block" }}>
        <path d={d} fill="none" stroke="#f472b6" strokeWidth="1.5" />
      </svg>
    );
  })() : null;

  const panel = { background: "#11162a", borderRadius: 8, padding: 12, border: "1px solid #1e293b" };

  return (
    <div style={{ minHeight: "100vh", background: "#0c0f1a", color: "#e2e8f0", fontFamily: font, padding: 18 }}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <header style={{ marginBottom: 16 }}>
          <h1 style={{ fontSize: 22, fontWeight: 500, letterSpacing: "0.5px" }}>Linear Regression · ŷ = w · x + b</h1>
          <p style={{ color: "#94a3b8", fontSize: 12, marginTop: 4, lineHeight: 1.55 }}>
            Click the plane to drop (x, y) points. The green line is the current fit. Dashed segments are <span style={{ color: "#f472b6" }}>residuals</span> — the vertical distance from each point to the line. Training minimizes mean squared error (MSE) via gradient descent.
          </p>
        </header>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: 18 }}>
          <div style={panel}>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              style={{ width: "100%", display: "block", cursor: "crosshair" }}
              onClick={handleCanvasClick}
            >
              <rect x={0} y={0} width={W} height={H} fill="#0b1225" />
              {/* grid */}
              {ticksX.map((t) => {
                const [x1, y1] = toCanvas(t, Y_MIN);
                const [x2, y2] = toCanvas(t, Y_MAX);
                return <line key={`gx${t}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1e293b" strokeWidth="0.5" />;
              })}
              {ticksY.map((t) => {
                const [x1, y1] = toCanvas(X_MIN, t);
                const [x2, y2] = toCanvas(X_MAX, t);
                return <line key={`gy${t}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1e293b" strokeWidth="0.5" />;
              })}
              {/* axes */}
              <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke="#475569" strokeWidth="1" />
              <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke="#475569" strokeWidth="1" />
              {/* tick labels */}
              {ticksX.map((t) => {
                const [x] = toCanvas(t, Y_MIN);
                return (
                  <g key={`tx${t}`}>
                    <line x1={x} y1={H - PAD_B} x2={x} y2={H - PAD_B + 4} stroke="#475569" strokeWidth="1" />
                    <text x={x} y={H - PAD_B + 16} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily={font}>{t}</text>
                  </g>
                );
              })}
              {ticksY.map((t) => {
                const [, y] = toCanvas(X_MIN, t);
                return (
                  <g key={`ty${t}`}>
                    <line x1={PAD_L - 4} y1={y} x2={PAD_L} y2={y} stroke="#475569" strokeWidth="1" />
                    <text x={PAD_L - 8} y={y + 3} textAnchor="end" fill="#94a3b8" fontSize="10" fontFamily={font}>{t}</text>
                  </g>
                );
              })}
              <text x={W - PAD_R} y={H - 8} textAnchor="end" fill="#94a3b8" fontSize="11" fontFamily={font}>x</text>
              <text x={14} y={PAD_T + 4} fill="#94a3b8" fontSize="11" fontFamily={font}>y</text>
              {/* residuals */}
              {showResid && points.map((p, i) => {
                const pred = w * p.x + b;
                const [px, pyData] = toCanvas(p.x, p.y);
                const [, pyFit] = toCanvas(p.x, pred);
                return (
                  <line
                    key={`r${i}`}
                    x1={px} y1={pyData} x2={px} y2={pyFit}
                    stroke="#f472b6" strokeWidth="1" strokeDasharray="3 3" opacity="0.75"
                  />
                );
              })}
              {/* fit line */}
              <line x1={lx1} y1={ly1} x2={lx2} y2={ly2} stroke="#34d399" strokeWidth="2.2" />
              {/* points */}
              {points.map((p, i) => {
                const [cx, cy] = toCanvas(p.x, p.y);
                return (
                  <g key={i}>
                    <circle cx={cx} cy={cy} r={6.5} fill="#38bdf8" opacity={0.22} />
                    <circle cx={cx} cy={cy} r={4} fill="#38bdf8" stroke="#0b1225" strokeWidth="1" />
                  </g>
                );
              })}
            </svg>
            <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
              <button onClick={toggleTrain} style={btn(training, "#34d399")}>{training ? "Stop" : "Train"}</button>
              <button onClick={reset} style={btn(false, "#64748b")}>Reset</button>
              <button onClick={() => setShowResid((s) => !s)} style={btn(showResid, "#f472b6")}>Residuals</button>
              <select
                onChange={(e) => { if (e.target.value) loadPreset(e.target.value); }}
                defaultValue=""
                style={{ background: "#1e293b", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 4, padding: "5px 10px", fontFamily: font, fontSize: 11 }}
              >
                <option value="">Presets…</option>
                {Object.entries(PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <span style={{ color: "#64748b", fontSize: 10, marginLeft: "auto" }}>{points.length} pts</span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={panel}>
              <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 8 }}>current fit</div>
              <div style={{ fontSize: 15, lineHeight: 1.6 }}>
                <div>ŷ = <span style={{ color: "#67e8f9" }}>{w.toFixed(3)}</span> · x + <span style={{ color: "#fbbf24" }}>{b.toFixed(3)}</span></div>
              </div>
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 6 }}>slope w · intercept b</div>
            </div>
            <div style={panel}>
              <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 6 }}>loss landscape + trajectory</div>
              <LossContour points={points} w={w} b={b} history={wHistory} />
            </div>
            <div style={panel}>
              <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 8 }}>metrics</div>
              <div style={{ fontSize: 11, lineHeight: 1.75 }}>
                <div>epoch: <span style={{ color: "#e2e8f0" }}>{epoch}</span></div>
                <div>MSE: <span style={{ color: "#f472b6" }}>{mse == null ? "–" : mse.toFixed(4)}</span></div>
                <div>R²: <span style={{ color: "#34d399" }}>{r2 == null ? "–" : r2.toFixed(4)}</span></div>
              </div>
              {lossChart && <div style={{ marginTop: 8 }}>{lossChart}</div>}
            </div>
          </div>
        </div>
        <footer style={{ marginTop: 18, color: "#475569", fontSize: 10, textAlign: "center" }}>
          batch gradient descent · loss = (1/n) Σ (ŷᵢ − yᵢ)² · lr = {LR}
        </footer>
      </div>
    </div>
  );
}
