import { Suspense } from "react";
import { RoomCanvasScreen } from "@/components/RoomCanvasScreen";

function RoomPageFallback() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-3 py-6 sm:px-5">
      <div className="rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] p-6 text-center shadow-[0_6px_20px_-6px_rgba(92,75,56,0.12)]">
        <p className="text-sm font-bold text-[#6E6256]">
          キャンバスをじゅんび中...
        </p>
      </div>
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
