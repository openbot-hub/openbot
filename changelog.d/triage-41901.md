### Fixed

- Agents can read PDFs with the OpenBot PDF tool again. In 0.96.6, the tool failed for every PDF, also for PDFs with no
  damage, with the text "OpenBot could not read this PDF."
- When one page of a PDF is damaged, an agent now gets the text of the other pages and the numbers of the pages that it
  could not read. Before, it got no text at all.
- When OpenBot cannot read a PDF, the agent now gets the reason and a next step for you, also for a PDF that a certificate
  or a document rights system protects. Before, it got only "OpenBot could not read this PDF."
