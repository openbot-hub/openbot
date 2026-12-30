### Fixed

- Reduce CPU and memory use when the OpenBot window is hidden or unfocused while agents stream replies. Before, hidden frames ran unthrottled updates and streaming reveal loops continued in the background.
- Keep desktop memory usage bounded during long sessions and across many agent and direct conversations. Before, evicted turn-step and workflow-canvas computations stayed attached in memory and several renderer conversation caches grew without a limit.
