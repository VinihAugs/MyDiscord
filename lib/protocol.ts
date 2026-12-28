export type Session = { room: string; id: string; token: string };
export type Member = { id: string; name: string };
export type MediaState = { mic: boolean; camera: boolean; screen: boolean };
export type RoomEvent = {
  id: number;
  sender: string;
  name: string;
  kind: "chat" | "signal" | "state";
  body: string;
  created: number;
};
export type PollResult = { members: Member[]; events: RoomEvent[] };
export type Signal = {
  description?: RTCSessionDescriptionInit | null;
  candidate?: RTCIceCandidateInit;
  state?: MediaState;
  screenId?: string | null;
  cameraId?: string | null;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}
export const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Não foi possível completar a operação.";

export async function roomRequest<T>(
  body: Record<string, unknown>,
  session: Session | null,
): Promise<T> {
  const response = await fetch("/api/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...session, ...body }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json();
  if (!response.ok)
    throw new ApiError(data.error || "Não foi possível conectar.", data.code);
  return data as T;
}
