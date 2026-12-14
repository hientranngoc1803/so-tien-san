import type { Metadata, Viewport } from "next";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { PWA_INIT_SCRIPT } from "@/lib/platform";
import { IS_TEST_ENV } from "@/lib/app-env";
import "./globals.css";

const AUTHOR = "Hien Tran Ngoc";

export const metadata: Metadata = {
  title: IS_TEST_ENV ? "[TEST] Sổ tiền sân" : "Sổ tiền sân",
  description: "Sổ tiền sân của đội cầu lông",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: IS_TEST_ENV ? "Sân (Test)" : "Sổ tiền sân", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1f6feb",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: PWA_INIT_SCRIPT }} />
      </head>
      <body>
        {IS_TEST_ENV && <div className="test-strip">BẢN TEST · dữ liệu thử, không phải sổ thật</div>}
        <div className="page">{children}</div>
        <footer className="site-footer">
          © 2026 {AUTHOR}. All rights reserved. | Designed &amp; Built by {AUTHOR}
        </footer>
      </body>
    </html>
  );
}
