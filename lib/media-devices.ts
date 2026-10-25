/** Replaces only the selected source, preserving screen-audio and other senders. */
export async function replaceOutgoingStream(connections: RTCPeerConnection[], previous: MediaStream | null, next: MediaStream, kind: 'audio' | 'video') {
  const track = next.getTracks().find(t => t.kind === kind);
  if (!track) throw new Error('O dispositivo não forneceu a mídia solicitada.');
  const before = previous?.getTracks() || [];
  const changed: Array<{ connection: RTCPeerConnection; sender: RTCRtpSender; old: MediaStreamTrack | null; added: boolean }> = [];
  try {
    const results = await Promise.allSettled(connections.map(async connection => {
      const sender = connection.getSenders().find(s => s.track && before.includes(s.track));
      if (sender) { const old = sender.track; await sender.replaceTrack(track); changed.push({ connection, sender, old, added: false }); }
      else { const added = connection.addTrack(track, next); changed.push({ connection, sender: added, old: null, added: true }); }
    }));
    const failed = results.find(r => r.status === 'rejected');
    if (failed) throw new Error('Não foi possível trocar o dispositivo nesta chamada.');
  } catch (error) {
    await Promise.allSettled(changed.map(async change => { if (change.added) change.connection.removeTrack(change.sender); else await change.sender.replaceTrack(change.old); }));
    throw error;
  }
}

/** Changes capture processing without unmuting the microphone or touching screen audio. */
export async function applyNoiseSuppression(track: MediaStreamTrack, enabled: boolean) {
  const previous = track.getConstraints();
  try {
    await track.applyConstraints({ ...previous, noiseSuppression: { exact: enabled } });
    const actual = track.getSettings().noiseSuppression;
    if (actual !== enabled) throw new Error('O navegador não confirmou a redução de ruído.');
  } catch (error) {
    await track.applyConstraints(previous).catch(() => {});
    throw error;
  }
}
