"use client";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { confirmPayment, createOrder } from "@/lib/setup/payments";
import type { Order, PayMethod } from "@/lib/setup/payments";
import { formatINR, ModelDef, Plan } from "@/lib/setup/types";

const TABS: [PayMethod, string][] = [
  ["upi", "UPI"], ["qr", "Scan QR code"], ["card", "Credit / Debit card"], ["netbanking", "Net banking"], ["paypal", "PayPal"],
];
const BANKS = ["HDFC Bank", "ICICI Bank", "State Bank of India", "Axis Bank", "Kotak Mahindra Bank"];
type Status = "waiting" | "processing" | "failed" | "paid";

/** Demo QR only (deterministic pattern from the order id, not scannable). */
function FakeQr({ seed }: { seed: string }) {
  const N = 25;
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
  const origins = [[0, 0], [N - 7, 0], [0, N - 7]];
  const finder = (x: number, y: number): boolean | null => {
    for (const [ox, oy] of origins) {
      const dx = x - ox, dy = y - oy;
      if (dx >= -1 && dx <= 7 && dy >= -1 && dy <= 7) {
        if (dx < 0 || dx > 6 || dy < 0 || dy > 6) return false;
        const d = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
        return d === 3 || d <= 1;
      }
    }
    return null;
  };
  const cells: ReactElement[] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const f = finder(x, y);
      const on = f === null ? rnd() > 0.52 : f;
      if (on) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
    }
  return (
    <svg viewBox="-2 -2 29 29" width="134" height="134" role="img" aria-label="Demo QR code">
      <rect x="-2" y="-2" width="29" height="29" fill="#fff" />
      <g fill="#000">{cells}</g>
    </svg>
  );
}

export default function CheckoutModal({
  models, plan = "monthly", onClose, onPaid,
}: { models: ModelDef[]; plan?: Plan; onClose: () => void; onPaid: (o: Order) => void }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState<PayMethod>("qr");
  const [status, setStatus] = useState<Status>("waiting");
  const [msg, setMsg] = useState("");
  const [fail, setFail] = useState(false);
  const [upi, setUpi] = useState("");
  const [card, setCard] = useState({ number: "", expiry: "", cvv: "", name: "" });
  const [bank, setBank] = useState(BANKS[0]);
  const busy = status === "processing";

  useEffect(() => {
    createOrder(models.map((m) => m.id), plan).then(setOrder);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  function validate(m: PayMethod): string {
    if (m === "upi" && !/^[\w.\-]{2,}@[\w]{2,}$/.test(upi.trim())) return "Enter a valid UPI ID, e.g. name@bank.";
    if (m === "card") {
      if (!/^\d{16}$/.test(card.number.replace(/\s/g, ""))) return "Card number must be 16 digits.";
      if (!/^\d{2}\/\d{2}$/.test(card.expiry)) return "Expiry must be MM/YY.";
      if (!/^\d{3,4}$/.test(card.cvv)) return "Enter a valid CVV.";
      if (!card.name.trim()) return "Enter the name on the card.";
    }
    return "";
  }

  async function pay(m: PayMethod) {
    if (!order || busy) return;
    const v = validate(m);
    if (v) { setMsg(v); return; }
    setMsg("");
    setStatus("processing");
    const res = await confirmPayment(order.orderId, m, { simulateFailure: fail });
    if (res.ok) { setStatus("paid"); onPaid(order); }
    else { setStatus("failed"); setMsg(res.error ?? "Payment failed."); }
  }

  const total = order ? formatINR(order.total) : "…";
  const badge = {
    waiting: <span className="sw-badge sw-badge-warn">● Waiting for payment…</span>,
    processing: <span className="sw-badge sw-badge-warn">● Processing…</span>,
    failed: <span className="sw-badge sw-badge-err">● Payment failed</span>,
    paid: <span className="sw-badge sw-badge-ok">● Paid</span>,
  }[status];

  const payBtn = (
    <button className="sw-btn sw-btn-primary" disabled={!order || busy} onClick={() => pay(method)}>
      {busy ? "Processing…" : `Pay ${total}`}
    </button>
  );

  return (
    <div className="sw-backdrop" role="dialog" aria-modal="true" aria-label="Secure checkout">
      <div className="sw-modal">
        <div className="sw-modal-head">
          <div>
            <div className="sw-brand-sm">OPTIXON</div>
            <div className="sw-muted">Secure checkout · order {order?.orderId ?? "…"}</div>
          </div>
          <div className="sw-amount">
            <span className="sw-muted">Amount payable</span>
            <div>
              <strong>{total}</strong>
              <button className="sw-x" aria-label="Close" disabled={busy} onClick={onClose}>×</button>
            </div>
          </div>
        </div>

        <div className="sw-modal-body">
          <div className="sw-tabs">
            {TABS.map(([id, label]) => (
              <button key={id} className={`sw-tab ${method === id ? "is-active" : ""}`} onClick={() => { setMethod(id); setMsg(""); if (status === "failed") setStatus("waiting"); }} disabled={busy}>
                {label}
              </button>
            ))}
            <div className="sw-summary">
              {models.map((m) => m.name).join(", ")}
              <br />
              {order && `incl. GST ${formatINR(order.gst)}`}
            </div>
          </div>

          <div className="sw-pane">
            {method === "qr" && order && (
              <>
                <strong>Scan to pay {total}</strong>
                <div className="sw-qr"><FakeQr seed={order.orderId} /></div>
                <p className="sw-muted sw-center">Open any UPI app, tap Scan and pay. This code is valid for 5 minutes. Demo picture only: your phone cannot scan it.</p>
                {badge}
                <button className="sw-btn" disabled={busy} onClick={() => pay("qr")}>Demo: I scanned and paid</button>
              </>
            )}
            {method === "upi" && (
              <>
                <input className="sw-input" placeholder="yourname@bank" value={upi} onChange={(e) => setUpi(e.target.value)} />
                {badge}{payBtn}
              </>
            )}
            {method === "card" && (
              <>
                <input className="sw-input" inputMode="numeric" placeholder="Card number" maxLength={19} value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} autoComplete="off" />
                <div className="sw-two">
                  <input className="sw-input" placeholder="MM/YY" maxLength={5} value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value })} autoComplete="off" />
                  <input className="sw-input" placeholder="CVV" maxLength={4} type="password" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value })} autoComplete="off" />
                </div>
                <input className="sw-input" placeholder="Name on card" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />
                {badge}{payBtn}
              </>
            )}
            {method === "netbanking" && (
              <>
                <select className="sw-input" value={bank} onChange={(e) => setBank(e.target.value)}>
                  {BANKS.map((b) => <option key={b}>{b}</option>)}
                </select>
                {badge}{payBtn}
              </>
            )}
            {method === "paypal" && (
              <>
                <p className="sw-muted sw-center">You would be redirected to PayPal to approve this payment.</p>
                {badge}{payBtn}
              </>
            )}

            {msg && <div className="sw-banner sw-banner-err">{msg}</div>}
            <label className="sw-check">
              <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} disabled={busy} />
              Test mode: make this payment fail
            </label>
          </div>
        </div>
        <p className="sw-muted sw-foot">Demo gateway. In the real product the gateway&apos;s own window collects these details, so your server never sees card or bank data.</p>
      </div>
    </div>
  );
}