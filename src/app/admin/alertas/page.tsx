import type { Metadata } from "next";
import AdminAlertas from "./AdminAlertas";

export const metadata: Metadata = {
  title: "Admin alertas | Precios Super San Juan",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminAlertas />;
}
