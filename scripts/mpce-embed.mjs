// The only browser script the site emits. It sizes the same-origin study-board
// iframes on the homepage (/MPCE/#/embed and /opensre/#/embed) from the height
// messages each board posts. build.mjs inlines it; check.mjs rejects any other
// <script> element.
export const MPCE_FRAME_ID = "mpce-board";
export const OPENSRE_FRAME_ID = "opensre-board";

const FRAME_MESSAGES = { [MPCE_FRAME_ID]: "mpce-embed-height", [OPENSRE_FRAME_ID]: "opensre-embed-height" };

export const MPCE_EMBED_SCRIPT = `(() => {
  const frames = ${JSON.stringify(FRAME_MESSAGES)};
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data) return;
    for (const [id, type] of Object.entries(frames)) {
      const frame = document.getElementById(id);
      if (!frame || event.source !== frame.contentWindow || data.type !== type) continue;
      const height = Number(data.height);
      if (!Number.isFinite(height) || height < 200 || height > 6000) return;
      frame.style.height = \`\${Math.ceil(height)}px\`;
    }
  });
})();`;

export const MPCE_EMBED_SCRIPT_TAG = `<script>${MPCE_EMBED_SCRIPT}</script>`;
