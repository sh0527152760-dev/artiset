import { PoolScreen } from "@/components/admin/PoolScreen";

export default async function PoolPage({ params }: PageProps<"/admin/pools/[id]">) {
  const { id } = await params;
  return <PoolScreen id={id} />;
}
