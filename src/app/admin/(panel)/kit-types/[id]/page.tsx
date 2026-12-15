import { KitTypeEditor } from "@/components/admin/KitTypeEditor";

export default async function Page({ params }: PageProps<"/admin/kit-types/[id]">) {
  return <KitTypeEditor id={(await params).id} />;
}
