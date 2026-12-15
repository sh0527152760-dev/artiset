import { PrepListScreen } from "@/components/app/PrepListScreen";

export default async function Page(props: PageProps<"/app/orders/[id]/prep">) {
  return <PrepListScreen id={(await props.params).id} />;
}
