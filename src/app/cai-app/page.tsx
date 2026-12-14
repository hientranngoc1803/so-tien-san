import Link from "next/link";
import type { Metadata } from "next";
import InstallGuide from "@/components/InstallGuide";
import ThemeMenu from "@/components/ThemeMenu";

export const metadata: Metadata = {
  title: "Cài app · Sổ tiền sân",
  description: "Cài Sổ tiền sân lên màn hình chính để vote và xem sổ nhanh hơn",
};

export default function InstallPage() {
  return (
    <main className="container" style={{ maxWidth: 520 }}>
      <div className="topbar">
        <Link href="/" className="brand">
          🏸 Sổ tiền sân
        </Link>
        <div className="hstack">
          <Link href="/vote" className="small">
            Vote
          </Link>
          <ThemeMenu />
        </div>
      </div>
      <div className="card stack">
        <div className="hstack">
          <img src="/icons/icon-192.png" alt="" width={48} height={48} style={{ borderRadius: 12 }} />
          <div>
            <h1 style={{ margin: 0 }}>Cài app</h1>
            <div className="muted small">Mở nhanh từ màn hình chính, không cần tải từ kho ứng dụng.</div>
          </div>
        </div>
        <InstallGuide />
      </div>
    </main>
  );
}
