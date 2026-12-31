import "./globals.css";
import "./room.css";
import "./controls.css";
import { LocaleProvider } from "../components/locale";

export const metadata = {
  title: "YODA COMMS",
  description: "Chat, voz, webcam e tela em salas temporárias por convite.",
  icons: { icon: "/signal.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
