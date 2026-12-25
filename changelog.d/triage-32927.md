### Fixed

- When a model service refuses a request from an agent on OpenRouter, or on another service that runs on Pi, and gives no clear reason, the chat now says "The model service refused the request. Select a different model, or check your access to this model at the service." Before, the chat showed the raw provider error, such as "400 Provider returned error" with its JSON details. A refusal that gives a clear reason still shows that reason.
