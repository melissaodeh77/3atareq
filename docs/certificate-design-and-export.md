# Certificate design and export

Open `http://localhost:5173/app/certificate` for the milestone preview and issued artwork. The design uses the original wordmark, deep teal, thin gold borders, IBM Plex Sans Arabic and Inter. The illustration uses one 1080 × 1350 canvas for the page and export, with matching screen-reader names and status text on the page. The painter waits for fonts and the local wordmark. Text measurements fit lengthy nicknames inside the border without wrapping the reference over other content.

Save image generates a portrait PNG. Save PDF embeds that same canvas on a single 576 × 720 point page through the lazily imported jsPDF export module. This preserves Arabic shaping across viewers. The PDF artwork is raster and desktop screen-reader users can access the corresponding certificate label and metadata on the page. A downloaded file contains only the certificate, including the local demonstration designation.

Share checks browser support for sharing an image file. The fallback enables download and a generic copyable caption. Cancelling a browser share sheet leaves the screen available. The interface makes no claim about publication. The artwork is cleared from the export state if issuance becomes invalid.

Sample exports and browser screenshots are in `artifacts/phase-7/`. [jsPDF documentation](https://github.com/parallax/jsPDF)
