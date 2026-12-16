import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import AppShell from "@/components/AppShell";
import { getUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Jmaie",
  description: "Money, food and training in one place",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F8F8FB",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser().catch(() => null);
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        {/* Apply the saved theme before paint (light by default). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('jmaie-theme')||'light';if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t)}catch(e){}`,
          }}
        />
      </head>
      <body>
        <AppShell user={user && { username: user.username, features: user.features }}>{children}</AppShell>
      </body>
    </html>
  );
}
