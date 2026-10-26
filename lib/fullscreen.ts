/** The same control enters and exits fullscreen; browser events also handle Escape. */
export async function toggleElementFullscreen(element: HTMLElement, owner: Document = document) {
  if (owner.fullscreenElement === element) await owner.exitFullscreen();
  else await element.requestFullscreen?.();
}
