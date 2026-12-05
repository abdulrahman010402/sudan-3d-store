import { PhoneAccessoryList } from "../../../components/checkout/PhoneAccessoryList";

export default function PhoneAccessoriesPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4">
      <h1 className="text-2xl font-bold">إكسسوارات الهواتف</h1>
      <PhoneAccessoryList />
    </main>
  );
}
