### Fixed

- A chat or a scheduled run with Gemini no longer starts without its browser and its other OpenBot tools when Gemini
  starts slowly. OpenBot now sees this and opens the chat again before the message runs. Before, the run could end as
  "Succeeded", although the agent could not use the browser.
