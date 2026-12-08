import { Suspense } from "react";
import { RoomCanvasScreen } from "@/components/RoomCanvasScreen";

function RoomPageFallback() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-6 text-center sm:border-l sm:border-[#E6DDD0]/80 sm:px-7">
      <p className="text-sm font-bold text-[#6E6256]">
        キャンバスをじゅんび中...
      </p>
    </main>
  );
}

async function RoomPageContent({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  return <RoomCanvasScreen roomId={roomId} />;
}

export default function RoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  return (
    <Suspense fallback={<RoomPageFallback />}>
      <RoomPageContent params={params} />
    </Suspense>
  );
}
