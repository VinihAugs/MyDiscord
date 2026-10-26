import './globals.css';
import './controls.css';
export const metadata = { title: 'Servidor do Yoda — chat, voz e tela', description: 'Chat, voz, webcam e tela em salas temporárias por convite.' };
export default function Layout({ children }: {
    children: React.ReactNode;
}) { return <html lang="pt-BR"><body>{children}</body></html>; }
