# Asset provenance review

Reviewed from the repository and installed package metadata on 2026-12-28. This inventory records evidence, not a legal clearance.

| Assets | Evidence | Status / follow-up |
| --- | --- | --- |
| `public/maps/ancient.jpg`, `anubis.jpg`, `cache.jpg`, `dust2.jpg`, `dust2-hero.jpg`, `inferno.jpg`, `mirage.jpg`, `nuke.jpg` | Added together in the commit named `feat: apply CS2 visual theme and map artwork`. No source URL, creator attribution, permission or license file accompanies them. | Usage rights unconfirmed. Record the source, creator and applicable permission for each file, or replace with owned/licensed artwork before presenting them as reusable portfolio assets. Visual association with Counter-Strike does not establish permission or endorsement. |
| `public/favicon.svg` | Existing vector file without attribution or license information. | Provenance unconfirmed. Obtain the original source or use an original mark. |
| Lucide icons (`lucide-react`) | Package distributed under ISC; see its installed `LICENSE` and [upstream license](https://github.com/lucide-icons/lucide/blob/main/LICENSE). | Preserve third-party notices in redistributed distributions. |
| MediaPipe runtime and models | Pinned `@mediapipe/selfie_segmentation@0.1.1675465747` package declares Apache-2.0 and points to the MediaPipe project. Assets are copied unchanged during build/dev. | The package declaration is the available evidence. Check upstream model-specific notices when preparing a redistributed bundle; the npm package does not include a separate license file. [Upstream](https://github.com/google-ai-edge/mediapipe). |
| Font names in CSS | `Chakra Petch` and `Barlow` are named, but no font files or font-loading integration are present. | Browsers normally use the sans-serif fallback; no font asset was added in this audit. |
| Uploaded camera backgrounds | Selected locally by the participant; no upload endpoint exists. | The participant must have permission to share the image. Local processing does not grant redistribution rights. |

No project-wide source license is present. This audit does not select one on the owner's behalf. Screenshots document the actual interface and inherit the unresolved status of the artwork visible inside it.
