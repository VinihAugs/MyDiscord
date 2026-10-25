export type NegotiationState = {
  pc: RTCPeerConnection; making: boolean; answering: boolean; ignore: boolean;
  pending: RTCIceCandidateInit[];
};
/** Perfect negotiation: a polite peer rolls back on glare; stale ICE never prevents an answer. */
export async function acceptDescription(p: NegotiationState, description: RTCSessionDescriptionInit, polite: boolean) {
  const ready = !p.making && (p.pc.signalingState === 'stable' || p.answering);
  p.ignore = !polite && description.type === 'offer' && !ready;
  if (p.ignore) return false;
  p.answering = description.type === 'answer';
  try { await p.pc.setRemoteDescription(description); } finally { p.answering = false; }
  const candidates = p.pending.splice(0);
  for (const candidate of candidates) {
    try { await p.pc.addIceCandidate(candidate); } catch { /* May belong to a rolled-back offer. New ICE candidates still follow. */ }
  }
  return true;
}
