import { OrderDetail } from "@/components/app/OrderDetail";

export default async function Page(props: PageProps<"/app/orders/[id]">) {
  return <OrderDetail id={(await props.params).id} />;
}
