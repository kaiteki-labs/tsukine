import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

// Made on this PC, with no outside service. It is there to make people stop and read.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const pick = (n: number) => Math.floor(Math.random() * n);
const challenge = () => ({ text: Array.from({ length: 5 }, () => LETTERS[pick(LETTERS.length)]).join(""), a: 3 + pick(7), b: 3 + pick(7) });

export default function Warning({ id, onClose }: { id: string; onClose: () => void }) {
  const [code, setCode] = useState(challenge);
  const [sum, setSum] = useState(false);
  const [typed, setTyped] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [hide, setHide] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const solved = typed.trim().toUpperCase() === (sum ? String(code.a + code.b) : code.text);

  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    g.fillStyle = "#fbe7e4";
    g.fillRect(0, 0, 220, 70);
    g.font = "700 34px Consolas, monospace";
    g.textBaseline = "middle";
    [...code.text].forEach((letter, i) => {
      g.save();
      g.translate(24 + i * 40, 35 + pick(14) - 7);
      g.rotate((Math.random() - 0.5) * 0.8);
      g.fillStyle = "#24132f";
      g.fillText(letter, -9, 0);
      g.restore();
    });
    g.strokeStyle = "#a92a70";
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(pick(220), pick(70));
      g.lineTo(pick(220), pick(70));
      g.stroke();
    }
  }, [code, sum]);

  const renew = (useSum: boolean) => { setSum(useSum); setCode(challenge()); setTyped(""); };
  const accept = () => invoke("accept_adblock", { id, dontShow: hide }).then(onClose, e => setError(String(e)));

  return <div className="overlay" role="alertdialog" aria-modal="true" aria-labelledby="warning-title" onKeyDown={e => e.key === "Escape" && onClose()}>
    <div className="warning">
      <h1 id="warning-title">⚠ Your account could be banned</h1>
      <ul>
        <li>Blocking ads breaks the terms of service of YouTube and Spotify.</li>
        <li><b>Spotify can suspend or permanently close your account.</b> YouTube can block playback or act against your account.</li>
        <li>You could lose your playlists, your library and any subscription you paid for.</li>
      </ul>
      <p className="disclaimer">Tsukine and its developer take NO responsibility for any ban, suspension or loss. You use ad blocking entirely at your own risk.</p>
      <label><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} /> I have read this, I accept all the risk, and the developer is not responsible.</label>
      <div className="captcha">
        {sum ? <strong>What is {code.a} + {code.b}?</strong> : <canvas ref={canvas} width={220} height={70} aria-label="Captcha image" />}
        <input placeholder={sum ? "Answer" : "Type the code"} aria-label="Captcha answer" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} />
      </div>
      <p>
        <button onClick={() => renew(sum)}>New code</button>
        <button onClick={() => renew(!sum)}>{sum ? "Use a picture instead" : "Can’t see it? Use a sum"}</button>
      </p>
      <label><input type="checkbox" checked={hide} onChange={e => setHide(e.target.checked)} /> Don’t show this warning again</label>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button autoFocus onClick={onClose}>Cancel</button>
        <button className="danger" disabled={!accepted || !solved} onClick={accept}>Turn on ad blocking</button>
      </div>
    </div>
  </div>;
}
