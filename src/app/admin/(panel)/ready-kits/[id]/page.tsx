import { ReadyKitEditor } from "@/components/admin/ReadyKitEditor";

export default async function Page({ params }: PageProps<"/admin/ready-kits/[id]">) {
  return <ReadyKitEditor id={(await params).id} />;
}
