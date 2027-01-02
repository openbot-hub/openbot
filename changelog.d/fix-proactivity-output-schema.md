### Fixed

- Send structured JSON schemas for proactive follow-up and assistance checks on providers that support schema-constrained output, with automatic fallback when a provider or model rejects schema constraints. Before, models that drifted on enum values or character limits could fail proactivity checks with schema errors.
