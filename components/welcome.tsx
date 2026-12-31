import { useState } from "react";
import { ArrowRight, AudioLines, MessagesSquare, MonitorUp, Link2, UsersRound } from "lucide-react";
import { useLocale } from "./locale";

export function Mark() {
  return (
    <svg className="brand-mark" aria-hidden="true" viewBox="0 0 40 40" fill="none">
      <rect width="40" height="40" rx="13" fill="#8B5CF6" />
      <path d="M9 16v8m5-14v10m6-4v14m6-20v10m5-4v8" stroke="white" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

function SignalArt() {
  return (
    <svg className="signal" viewBox="0 0 560 430" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="pulse">
          <stop stopColor="#8871ff" />
          <stop offset=".5" stopColor="#f3dfff" />
          <stop offset="1" stopColor="#b783ff" />
        </linearGradient>
        <radialGradient id="sphere" cx=".4" cy=".38" r=".64">
          <stop stopColor="#3c256f" />
          <stop offset=".78" stopColor="#211744" />
          <stop offset="1" stopColor="#845ce0" />
        </radialGradient>
      </defs>
      <circle cx="280" cy="215" r="194" stroke="#bba9ff" strokeOpacity=".22" strokeDasharray="2 8" />
      <circle cx="280" cy="215" r="162" stroke="#9f80ff" strokeOpacity=".28" />
      <circle cx="280" cy="215" r="137" fill="url(#sphere)" stroke="#bda7ff" />
      {[-1, 1].map((d) => (
        <g key={d} transform={"rotate(" + d * 22 + " 280 215)"}>
          <ellipse cx="280" cy="215" rx="264" ry="75" stroke="#b8a3ff" strokeOpacity=".5" />
          <circle cx={d === 1 ? 16 : 544} cy="215" r="6" fill="#dfcaff" />
        </g>
      ))}
      <g stroke="url(#pulse)" strokeWidth="7" strokeLinecap="round">
        <path
          d={[8, 16, 25, 12, 35, 62, 30, 19, 47, 76, 38, 25, 52, 24, 12, 21, 8]
            .map((h, i) => "M" + (184 + i * 12) + " " + (215 - h) + "v" + h * 2)
            .join(" ")}
        />
      </g>
      <circle cx="181" cy="48" r="4" fill="#e2d6ff" />
      <circle cx="445" cy="317" r="5" fill="#bb97ff" />
    </svg>
  );
}

export function Welcome({ onCreate, onInvite }: { onCreate: () => void; onInvite: (room: string) => void }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false),
    [invalid, setInvalid] = useState(false);
  return (
    <>
      <section className="landing-hero">
        <div>
          <span className="hero-badge">
            <UsersRound size={16} />
            {t("Salas temporárias · até 8 pessoas")}
          </span>
          <h1>
            {t("Sua turma,")}
            <br />
            <em>{t("na mesma onda.")}</em>
          </h1>
          <p>
            {t("Converse por voz, vídeo e chat. Compartilhe sua tela e convide quem quiser com um link.")}
          </p>
          <div className="actions">
            <button className="primary" onClick={onCreate}>
              {t("Entrar na sala")}
              <ArrowRight size={18} />
            </button>
            <button className="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
              <Link2 size={17} />
              {t("Tenho um convite")}
            </button>
          </div>
          {open && (
            <form
              className="invite"
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  const url = new URL(String(new FormData(e.currentTarget).get("link")));
                  const room = url.searchParams.get("room");
                  if (url.origin === location.origin && room) {
                    onInvite(room);
                    return;
                  }
                } catch {}
                setInvalid(true);
              }}
            >
              <input
                name="link"
                required
                placeholder={t("Cole o link do convite")}
                aria-label={t("Cole o link do convite")}
                onChange={() => setInvalid(false)}
              />
              <button className="primary" aria-label={t("Continuar")}>
                <ArrowRight />
              </button>
              {invalid && <small role="alert">{t("Convite inválido.")}</small>}
            </form>
          )}
        </div>
        <SignalArt />
      </section>
      <section className="feature-grid">
        {(
          [
            [AudioLines, t("Voz e vídeo"), t("Ajuste o áudio de cada pessoa.")],
            [MonitorUp, t("Compartilhe sua tela"), t("Mostre a tela com ou sem som.")],
            [MessagesSquare, t("Conversa temporária"), t("O histórico some ao fechar a sala.")],
          ] as const
        ).map(([Icon, title, detail]) => (
          <article key={title}>
            <Icon />
            <div>
              <h2>{title}</h2>
              <p>{detail}</p>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
