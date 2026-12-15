import "./fetch-mock";
import { Component, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { useLocation } from "./shims/router";
import { NotFoundError } from "./shims/next-navigation";
import SiteLayout from "@/app/(site)/layout";
import Home from "@/app/(site)/page";
import CatalogPage from "@/app/(site)/catalog/page";
import KitPage from "@/app/(site)/kit/[id]/page";
import BuilderPage from "@/app/(site)/builder/page";
import OrderPage from "@/app/(site)/order/page";
import OrderSuccessPage from "@/app/(site)/order-success/page";
import QuotePage from "@/app/(site)/quote/page";
import ContactPage from "@/app/(site)/contact/page";
import NotFound from "@/app/(site)/not-found";

class Boundary extends Component<{ children: ReactNode; k: string }, { nf: boolean }> {
  state = { nf: false };
  static getDerivedStateFromError(e: unknown) {
    if (e instanceof NotFoundError) return { nf: true };
    throw e;
  }
  componentDidUpdate(prev: { k: string }) {
    if (prev.k !== this.props.k && this.state.nf) this.setState({ nf: false });
  }
  render() {
    return this.state.nf ? <NotFound /> : this.props.children;
  }
}

function Page({ path }: { path: string }) {
  const kit = path.match(/^\/kit\/([^/]+)$/);
  const P = KitPage as unknown as (p: { params: { id: string } }) => ReactNode;
  if (kit) return <P params={{ id: kit[1] }} />;
  const map: Record<string, () => ReactNode> = {
    "/": Home as () => ReactNode,
    "/catalog": CatalogPage as () => ReactNode,
    "/builder": BuilderPage,
    "/order": OrderPage,
    "/order-success": OrderSuccessPage,
    "/quote": QuotePage,
    "/contact": ContactPage as () => ReactNode,
  };
  const C = map[path];
  if (!C) return <NotFound />;
  return <C />;
}

function App() {
  const { path } = useLocation();
  const Layout = SiteLayout as unknown as (p: { children: ReactNode }) => ReactNode;
  return (
    <>
      <div className="no-print bg-brand-ink py-1.5 text-center text-xs text-white">
        תצוגה חיה להדגמה · נתוני דוגמה · שליחת הזמנה כאן אינה נשמרת ואינה נשלחת
      </div>
      <Layout>
        <Boundary k={path}>
          <Suspense fallback={<p className="py-16 text-center text-sm">טוען…</p>}>
            <Page key={path} path={path} />
          </Suspense>
        </Boundary>
      </Layout>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
