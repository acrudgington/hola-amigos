import { useState } from "react";
import { BADGES, OUTFITS, RARITY, STICKERS, nextBadges } from "../domain/rewards.ts";
import type { Progress } from "../domain/progress.ts";
import { darken } from "../lib/utils.ts";
import { Button, Card, Segmented } from "../components/ui.tsx";
import { Luna, Sol } from "../components/Mascots.tsx";
import { Art } from "../components/Art.tsx";

type Tab = "badges" | "stickers" | "outfits";
const TABS = [["badges", "🏆 Badges"], ["stickers", "✨ Stickers"], ["outfits", "🎩 Dress up"]] as const;

export function TrophyScreen({ progress, onEquip }: { progress: Progress; onEquip: (who: "sol" | "luna", outfitId: string) => void }) {
  const [tab, setTab] = useState<Tab>("badges");
  const badges = new Set(progress.badges || []);
  const stickers = new Set(progress.stickers || []);
  const outfits = new Set([...(progress.outfits || []), "none"]);
  const current = { sol: progress.solOutfit || "none", luna: progress.lunaOutfit || "none" };
  const earned = BADGES.filter(b => badges.has(b.id));
  const next = nextBadges(progress, 3);
  const nextIds = new Set(next.map(n => n.badge.id));
  const locked = BADGES.filter(b => !badges.has(b.id) && !nextIds.has(b.id));
  const [showAll, setShowAll] = useState(false);

  return <div>
    <div>
      <div className="text-center" style={{ marginBottom: 16 }}>
        <div className="float"><Art e="🏆" size={72} eager /></div>
        <h1 className="h2">Trophy shelf</h1>
      </div>
      <div style={{ marginBottom: 18 }}><Segmented id="trophy-tabs" options={TABS} value={tab} onChange={setTab} /></div>

      {tab === "badges" && <>
        <p className="small muted text-center" style={{ marginBottom: 14 }}>{badges.size} of {BADGES.length} badges earned</p>
        {next.length > 0 && <section className="next-badges" aria-labelledby="next-badges-title">
          <h2 id="next-badges-title" className="eyebrow" style={{ marginBottom: 8 }}>🎯 Next to win</h2>
          <div className="stack" style={{ "--gap": "10px" }}>
            {next.map(({ badge: b, value, goal }) => <Card key={b.id} className="next-badge">
              <div className="next-badge__emoji"><Art e={b.emoji} size={44} /></div>
              <div className="grow">
                <div className="next-badge__name">{b.name}</div>
                <div className="tiny muted">{b.desc}</div>
                <div className="progress progress--thin" style={{ marginTop: 8 }} role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={value} aria-label={`${b.name}: ${value} of ${goal}`}>
                  <div className="progress__fill" style={{ width: `${(value / goal) * 100}%`, "--fill": "var(--sun)" }} />
                </div>
              </div>
              <div className="next-badge__count">{value}<span>/{goal}</span></div>
            </Card>)}
          </div>
        </section>}
        {earned.length > 0 && <>
          <h2 className="eyebrow" style={{ margin: "20px 0 8px" }}>🏆 Earned</h2>
          <div className="grid-2">
            {earned.map(b => <Card key={b.id} pad={false} className="trophy trophy--earned">
              <div className="trophy__emoji"><Art e={b.emoji} size={48} /></div>
              <div className="trophy__name">{b.name}</div>
              <div className="trophy__desc">{b.desc}</div>
            </Card>)}
          </div>
        </>}
        <div className="text-center" style={{ marginTop: 18 }}>
          <Button variant="ghost" size="sm" onClick={() => setShowAll(v => !v)} aria-expanded={showAll}>
            {showAll ? "Hide the locked badges ▲" : `See all ${locked.length} badges still to win ▼`}
          </Button>
        </div>
        {showAll && <div className="grid-3 locked-badges" style={{ marginTop: 12 }}>
          {locked.map(b => <div key={b.id} className="locked-badge" title={b.desc}>
            <Art e={b.emoji} size={30} still />
            <div className="locked-badge__name">{b.name}</div>
            <div className="locked-badge__desc">{b.desc}</div>
          </div>)}
        </div>}
      </>}

      {tab === "stickers" && <>
        <p className="small muted text-center" style={{ marginBottom: 14 }}>{stickers.size} of {STICKERS.length} stickers collected</p>
        <div className="grid-3">
          {STICKERS.map((s, i) => {
            const has = stickers.has(s.id);
            const rc = RARITY[s.rarity]?.c;
            return <div key={s.id} className={`sticker ${has ? "" : "sticker--locked"}`} title={has ? s.desc : `Locked: ${s.desc}`}
              style={{ "--rc": rc, "--rc-d": darken(rc), animationDelay: `${Math.min(i, 12) * 0.03}s` }}>
              <Art e={has ? s.emoji : "❓"} size={48} />
              <div style={{ fontSize: 11, fontWeight: 900, lineHeight: 1.15, marginTop: 4 }}>{has ? s.name : "???"}</div>
              <div style={{ fontSize: 10, color: "var(--muted)", fontWeight: 700, marginTop: 2, lineHeight: 1.2 }}>{has ? (s.rarity !== "common" ? <span style={{ color: rc, fontWeight: 900, textTransform: "uppercase" }}>{s.rarity}</span> : "") : s.desc}</div>
            </div>;
          })}
        </div>
      </>}

      {tab === "outfits" && <>
        <Card className="row row--center" style={{ gap: 30, marginBottom: 18 }}>
          <div className="text-center"><div className="float"><Sol size={92} outfit={current.sol} /></div><div className="h3">Sol</div></div>
          <div className="text-center"><div className="float float--delay"><Luna size={92} mood="happy" outfit={current.luna} /></div><div className="h3">Luna</div></div>
        </Card>
        {(["sol", "luna"] as const).map(who => <div key={who} style={{ marginBottom: 18 }}>
          <div className="eyebrow" style={{ marginBottom: 8, color: who === "sol" ? "var(--sun-d)" : "var(--luna)" }}>{who === "sol" ? "☀️ Sol’s outfit" : "🌙 Luna’s outfit"}</div>
          <div className="grid-4">
            {OUTFITS.map(o => {
              const has = outfits.has(o.id);
              const on = current[who] === o.id;
              return <button key={o.id} type="button" className="avatar-pick" aria-pressed={on} disabled={!has} onClick={() => onEquip(who, o.id)}
                title={has ? o.name : `Locked: ${o.desc}`} style={{ opacity: has ? 1 : 0.45, cursor: has ? "pointer" : "not-allowed", padding: "8px 2px" }}>
                <Art e={has ? o.emoji : "🔒"} size={34} />
                <div style={{ fontSize: 10, fontWeight: 900, marginTop: 2 }}>{o.name}</div>
              </button>;
            })}
          </div>
        </div>)}
        {OUTFITS.some(o => !outfits.has(o.id)) && <div className="card card--sun card--pad small">
          <div style={{ fontWeight: 900, color: "var(--sun-d)", marginBottom: 4 }}>🔒 How to unlock</div>
          {OUTFITS.filter(o => !outfits.has(o.id)).map(o => <div key={o.id} style={{ fontWeight: 700 }}>{o.emoji} {o.name} — {o.desc}</div>)}
        </div>}
      </>}
    </div>
  </div>;
}
